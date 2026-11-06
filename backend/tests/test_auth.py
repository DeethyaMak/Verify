import logging
from types import SimpleNamespace

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

import app.auth as auth
import app.db.repository as repository
import app.routes.review as review_routes
from app.db import rows
from app.llm.schemas import ReviewResult
from main import app as main_app

GOOD = "good-token"


class FakeAuth:
    """Knows one valid token; Supabase answers any other token with an error."""

    def __init__(self):
        self.asked = []

    def get_user(self, token):
        self.asked.append(token)
        if token != GOOD:
            raise RuntimeError("invalid JWT")
        return SimpleNamespace(user=SimpleNamespace(id="user-1"))


@pytest.fixture
def supabase(monkeypatch):
    fake = SimpleNamespace(auth=FakeAuth())
    monkeypatch.setattr(auth, "get_supabase", lambda: fake)
    return fake


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------- token checks


def test_a_valid_token_gives_the_user_id(supabase):
    assert auth.verify_token(GOOD) == "user-1"
    assert supabase.auth.asked == [GOOD]


def test_an_invalid_or_expired_token_gives_no_user(supabase):
    assert auth.verify_token("expired") is None


def test_no_user_can_be_verified_when_supabase_is_not_configured(monkeypatch):
    monkeypatch.setattr(auth, "get_supabase", lambda: None)

    assert auth.verify_token(GOOD) is None


# ---------------------------------------------------------------- the dependencies


@pytest.fixture
def probe(supabase):
    app = FastAPI()

    @app.get("/optional")
    def optional(user_id=Depends(auth.optional_user)):
        return {"user_id": user_id}

    @app.get("/required")
    def required(user_id=Depends(auth.current_user)):
        return {"user_id": user_id}

    return TestClient(app)


def test_optional_user_is_none_without_a_token_and_the_user_with_one(probe):
    assert probe.get("/optional").json() == {"user_id": None}
    assert probe.get("/optional", headers=bearer(GOOD)).json() == {"user_id": "user-1"}


def test_a_bad_token_is_a_401_even_where_sign_in_is_optional(probe):
    response = probe.get("/optional", headers=bearer("expired"))

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_a_required_route_rejects_a_missing_token_and_accepts_a_good_one(probe):
    missing = probe.get("/required")
    assert missing.status_code == 401
    assert missing.json() == {"detail": "Sign in to continue."}

    assert probe.get("/required", headers=bearer(GOOD)).json() == {"user_id": "user-1"}


def test_missing_and_invalid_credentials_get_the_same_unauthorized_response(probe):
    missing = probe.get("/required")
    invalid = probe.get("/required", headers=bearer("expired"))

    assert missing.status_code == invalid.status_code == 401
    assert missing.json() == invalid.json() == {"detail": "Sign in to continue."}


def test_provider_failure_does_not_expose_or_log_the_token(probe, monkeypatch, caplog):
    token = "sensitive-access-token"
    caplog.set_level(logging.INFO, logger="app.auth")

    def reject_token(received_token):
        assert received_token == token
        raise RuntimeError(f"Provider rejected {token}")

    provider = SimpleNamespace(auth=SimpleNamespace(get_user=reject_token))
    monkeypatch.setattr(auth, "get_supabase", lambda: provider)

    response = probe.get("/required", headers=bearer(token))

    assert response.status_code == 401
    assert response.json() == {"detail": "Sign in to continue."}
    assert token not in response.text
    assert token not in caplog.text
    assert "Provider rejected" not in caplog.text


def test_provider_initialization_failure_returns_generic_unauthorized(probe, monkeypatch):
    def fail_to_initialize():
        raise RuntimeError("Internal provider configuration detail")

    monkeypatch.setattr(auth, "get_supabase", fail_to_initialize)
    client = TestClient(probe.app, raise_server_exceptions=False)

    response = client.get("/required", headers=bearer(GOOD))

    assert response.status_code == 401
    assert response.json() == {"detail": "Sign in to continue."}
    assert "Internal provider configuration detail" not in response.text


# ---------------------------------------------------------------- saving with the owner


@pytest.fixture
def routes(supabase, monkeypatch):
    saved = []
    monkeypatch.setattr(review_routes, "review_code", lambda source, language, context=None: ReviewResult(issues=[], summary="ok"))
    monkeypatch.setattr(review_routes, "save_single_review", lambda **kwargs: saved.append(kwargs))
    return TestClient(main_app), saved


def test_a_signed_in_review_is_saved_for_that_user(routes):
    client, saved = routes

    response = client.post("/review", json={"source": "x = 1\n", "language": "python"}, headers=bearer(GOOD))

    assert response.status_code == 200
    assert [s["user_id"] for s in saved] == ["user-1"]


def test_an_anonymous_review_still_works_and_carries_no_user(routes):
    client, saved = routes

    response = client.post("/review", json={"source": "x = 1\n", "language": "python"})

    assert response.status_code == 200
    assert [s["user_id"] for s in saved] == [None]


def test_a_review_with_a_bad_token_is_refused_before_any_work(routes):
    client, saved = routes

    response = client.post("/review", json={"source": "x = 1\n", "language": "python"}, headers=bearer("expired"))

    assert response.status_code == 401 and saved == []


def test_the_single_file_route_also_passes_the_user(routes):
    client, saved = routes

    client.post("/review/file", files={"file": ("a.py", b"x = 1\n", "text/plain")}, headers=bearer(GOOD))

    assert saved[0]["user_id"] == "user-1"


def test_the_project_route_passes_the_user_to_the_save(supabase, monkeypatch):
    seen = {}

    def capture(files, result, context=None, user_id=None):
        seen["user_id"] = user_id
        return "analysis-1"

    monkeypatch.setattr(review_routes, "save_project_analysis", capture)
    client = TestClient(main_app)

    response = client.post(
        "/review/project", files=[("files", ("a.py", b"x = 1\n", "text/plain"))], headers=bearer(GOOD)
    )

    assert response.json()["analysis_id"] == "analysis-1" and seen == {"user_id": "user-1"}


# ---------------------------------------------------------------- the repository


def test_the_analysis_row_records_its_owner():
    row = rows.analysis_row(
        "a1", source_kind="files", file_count=1, model="m", project_summary=None, stats={}, graph=None, user_id="user-1"
    )

    assert row["user_id"] == "user-1"


def test_nothing_is_saved_for_an_anonymous_caller(monkeypatch):
    monkeypatch.setattr(repository, "SAVE_ANALYSES", True)
    monkeypatch.setattr(repository, "get_supabase", lambda: pytest.fail("the database must not be touched"))
    result = ReviewResult(issues=[], summary="ok")

    assert repository.save_single_review(path="x", language="python", source="a\n", result=result, source_kind="snippet") is None
