"""Guest/limited-access mode: anonymous devices get a lifetime cap on free reviews; signed-in users
never get capped. See docs/issues/FE-NAV-03 — Build Sidebar Account Menu.md (Scope addition: Guest /
Limited-Access Mode)."""

from types import SimpleNamespace

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

import app.auth as auth
import app.db.usage as usage_db
import app.routes.review as review_routes
from app.config import GUEST_REVIEW_LIMIT
from app.llm.schemas import ReviewResult
from main import app as main_app

DEVICE = "device-1"


def device_header(device_id=DEVICE):
    return {"X-Device-Id": device_id}


# ---------------------------------------------------------------- app/db/usage.py


class FakeUsageClient:
    """A minimal Supabase double for `device_usage`: select by device id, upsert a row."""

    def __init__(self, counts=None):
        self.counts = dict(counts or {})

    def table(self, name):
        assert name == "device_usage"
        return _UsageQuery(self)


class _UsageQuery:
    def __init__(self, client):
        self.client = client
        self.op = None
        self.device_id = None
        self.payload = None

    def select(self, _columns):
        self.op = "select"
        return self

    def eq(self, _column, value):
        self.device_id = value
        return self

    def upsert(self, payload):
        self.op = "upsert"
        self.payload = payload
        return self

    def execute(self):
        if self.op == "select":
            count = self.client.counts.get(self.device_id)
            return SimpleNamespace(data=[{"review_count": count}] if count is not None else [])
        if self.op == "upsert":
            self.client.counts[self.payload["device_id"]] = self.payload["review_count"]
            return SimpleNamespace(data=[self.payload])
        raise AssertionError("unsupported operation")


@pytest.fixture
def usage_client(monkeypatch):
    fake = FakeUsageClient()
    monkeypatch.setattr(usage_db, "get_supabase", lambda: fake)
    return fake


def test_an_unknown_device_has_no_recorded_usage(usage_client):
    assert usage_db.get_usage_count(DEVICE) == 0


def test_get_usage_count_returns_what_was_recorded(usage_client):
    usage_client.counts[DEVICE] = 3

    assert usage_db.get_usage_count(DEVICE) == 3


def test_usage_is_zero_when_supabase_is_not_configured(monkeypatch):
    monkeypatch.setattr(usage_db, "get_supabase", lambda: None)

    assert usage_db.get_usage_count(DEVICE) == 0


def test_recording_usage_increments_the_devices_count(usage_client):
    usage_client.counts[DEVICE] = 2

    usage_db.record_usage(DEVICE)

    assert usage_client.counts[DEVICE] == 3


def test_recording_usage_starts_a_new_device_at_one(usage_client):
    usage_db.record_usage(DEVICE)

    assert usage_client.counts[DEVICE] == 1


def test_recording_usage_with_a_known_count_skips_reading_it_again(usage_client, monkeypatch):
    usage_client.counts[DEVICE] = 5  # a stale value; the passed-in count should win

    def _fail(_device_id):
        raise AssertionError("get_usage_count should not be called when count is already known")

    monkeypatch.setattr(usage_db, "get_usage_count", _fail)

    usage_db.record_usage(DEVICE, count=5)

    assert usage_client.counts[DEVICE] == 6


def test_recording_usage_is_a_no_op_when_supabase_is_not_configured(monkeypatch):
    monkeypatch.setattr(usage_db, "get_supabase", lambda: None)

    usage_db.record_usage(DEVICE)  # must not raise


def test_reading_usage_never_raises_even_if_the_query_fails(monkeypatch):
    class Broken:
        def table(self, _name):
            raise RuntimeError("database unavailable")

    monkeypatch.setattr(usage_db, "get_supabase", lambda: Broken())

    assert usage_db.get_usage_count(DEVICE) == 0


# ---------------------------------------------------------------- the enforce_guest_limit dependency


@pytest.fixture
def guest_app():
    app = FastAPI()

    @app.get("/limited")
    def limited(device_id=Depends(auth.enforce_guest_limit)):
        return {"device_id": device_id}

    return app


@pytest.fixture
def guest_client(guest_app):
    return TestClient(guest_app)


def test_a_signed_in_caller_is_never_capped(guest_app, guest_client, monkeypatch):
    guest_app.dependency_overrides[auth.optional_user] = lambda: "user-1"
    monkeypatch.setattr(usage_db, "get_usage_count", lambda device_id: GUEST_REVIEW_LIMIT)

    response = guest_client.get("/limited", headers=device_header())

    assert response.status_code == 200
    assert response.json() == {"device_id": None}


def test_an_anonymous_caller_under_the_cap_is_let_through(guest_client, monkeypatch):
    monkeypatch.setattr(usage_db, "get_usage_count", lambda device_id: GUEST_REVIEW_LIMIT - 1)

    response = guest_client.get("/limited", headers=device_header())

    assert response.status_code == 200
    assert response.json() == {"device_id": DEVICE}


def test_an_anonymous_caller_at_the_cap_is_refused(guest_client, monkeypatch):
    monkeypatch.setattr(usage_db, "get_usage_count", lambda device_id: GUEST_REVIEW_LIMIT)

    response = guest_client.get("/limited", headers=device_header())

    assert response.status_code == 403
    assert "sign in" in response.json()["detail"].lower()


def test_an_anonymous_caller_with_no_device_id_is_let_through_uncapped(guest_client):
    response = guest_client.get("/limited")

    assert response.status_code == 200
    assert response.json() == {"device_id": None}


@pytest.mark.parametrize("bad_device_id", ["", "has a space", "semi;colon", "x" * 129])
def test_an_anonymous_caller_with_a_malformed_device_id_is_let_through_uncapped(
    guest_client, monkeypatch, bad_device_id
):
    monkeypatch.setattr(usage_db, "get_usage_count", lambda device_id: GUEST_REVIEW_LIMIT)

    response = guest_client.get("/limited", headers=device_header(bad_device_id))

    assert response.status_code == 200
    assert response.json() == {"device_id": None}


# ---------------------------------------------------------------- wired into the review routes


@pytest.fixture
def routes(monkeypatch):
    monkeypatch.setattr(
        review_routes, "review_code", lambda source, language, context=None: ReviewResult(issues=[], summary="ok")
    )
    recorded = []
    monkeypatch.setattr(
        review_routes.usage_db,
        "record_usage",
        lambda device_id, count=None: recorded.append((device_id, count)),
    )
    return TestClient(main_app), recorded


def test_an_anonymous_review_under_the_cap_succeeds_and_records_usage(routes, monkeypatch):
    client, recorded = routes
    monkeypatch.setattr(review_routes.usage_db, "get_usage_count", lambda device_id: 0)

    response = client.post("/review", json={"source": "x = 1\n", "language": "python"}, headers=device_header())

    assert response.status_code == 200
    assert recorded == [(DEVICE, 0)]


def test_recording_usage_reuses_the_count_already_read_by_the_cap_check(routes, monkeypatch):
    """`enforce_guest_limit` reads the count to check the cap; the route must reuse that value
    instead of reading it again when recording usage."""
    client, recorded = routes
    calls = []
    monkeypatch.setattr(
        review_routes.usage_db,
        "get_usage_count",
        lambda device_id: calls.append(device_id) or 3,
    )

    response = client.post("/review", json={"source": "x = 1\n", "language": "python"}, headers=device_header())

    assert response.status_code == 200
    assert calls == [DEVICE]  # read once, not again inside record_usage
    assert recorded == [(DEVICE, 3)]


def test_an_anonymous_review_at_the_cap_is_refused_before_any_review_work(routes, monkeypatch):
    client, recorded = routes
    monkeypatch.setattr(review_routes.usage_db, "get_usage_count", lambda device_id: GUEST_REVIEW_LIMIT)
    calls = []
    monkeypatch.setattr(review_routes, "review_code", lambda *a, **k: calls.append(1) or ReviewResult(issues=[], summary="ok"))

    response = client.post("/review", json={"source": "x = 1\n", "language": "python"}, headers=device_header())

    assert response.status_code == 403
    assert calls == [] and recorded == []


def test_an_anonymous_review_with_no_device_id_is_let_through_uncapped(routes):
    client, recorded = routes

    response = client.post("/review", json={"source": "x = 1\n", "language": "python"})

    assert response.status_code == 200
    assert recorded == []


@pytest.mark.parametrize(
    "call",
    [
        lambda client: client.post(
            "/review/file", files={"file": ("a.py", b"x = 1\n", "text/plain")}, headers=device_header()
        ),
        lambda client: client.post(
            "/review/project", files=[("files", ("a.py", b"x = 1\n", "text/plain"))], headers=device_header()
        ),
    ],
)
def test_the_file_and_project_routes_are_also_capped(routes, monkeypatch, call):
    client, recorded = routes
    monkeypatch.setattr(review_routes.usage_db, "get_usage_count", lambda device_id: GUEST_REVIEW_LIMIT)

    response = call(client)

    assert response.status_code == 403
    assert recorded == []
