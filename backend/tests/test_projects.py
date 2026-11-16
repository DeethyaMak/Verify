import io

import pytest
from fastapi.testclient import TestClient

import app.auth as auth
import app.db.projects as projects_store
import app.routes.projects as project_routes
from app.db import store
from app.llm.schemas import ProjectReviewResult
from main import app
from tests.fake_supabase import FakeSupabase

ME, OTHER = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"
GOOD = {"Authorization": "Bearer good"}


@pytest.fixture
def db(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(store, "get_supabase", lambda: fake)
    return fake


@pytest.fixture
def client(db, monkeypatch):
    monkeypatch.setattr(auth, "verify_token", lambda token: ME if token == "good" else None)
    return TestClient(app)


def upload(*files):
    return [("files", (name, content, "text/plain")) for name, content in files]


def make(client, name="Auth Service", **extra):
    response = client.post("/projects", json={"name": name, **extra}, headers=GOOD)
    assert response.status_code == 201, response.text
    return response.json()


# ---------------------------------------------------------------- projects


def test_the_routes_need_a_signed_in_user(client):
    assert client.get("/projects").status_code == 401
    assert client.post("/projects", json={"name": "x"}).status_code == 401
    assert client.post("/projects/x/analyze").status_code == 401


def test_a_project_is_created_with_cleaned_text(client):
    project = make(client, name="  Auth\nService  ", primary_goal="Security", framework="FastAPI")

    assert project["name"] == "Auth Service"
    assert (project["primary_goal"], project["framework"]) == ("Security", "FastAPI")
    assert (project["file_count"], project["analysis_count"]) == (0, 0)


def test_a_project_needs_a_name(client):
    response = client.post("/projects", json={"name": "   "}, headers=GOOD)

    assert response.status_code == 400 and "name" in response.json()["detail"]


def test_a_name_can_only_be_used_once_per_user_ignoring_case(client):
    make(client, "Auth Service")

    response = client.post("/projects", json={"name": "auth service"}, headers=GOOD)

    assert response.status_code == 409


def test_another_user_may_reuse_a_name(client, db, monkeypatch):
    make(client, "Auth Service")
    monkeypatch.setattr(auth, "verify_token", lambda token: OTHER)

    assert client.post("/projects", json={"name": "Auth Service"}, headers=GOOD).status_code == 201


def test_the_list_holds_only_my_projects_with_counts(client, db):
    mine = make(client, "Mine")
    client.put(f"/projects/{mine['id']}/files", files=upload(("a.py", b"x = 1\n"), ("b.py", b"y = 2\n")), headers=GOOD)
    db.seed("projects", {"id": "other-project", "user_id": OTHER, "name": "Theirs", "created_at": "t", "updated_at": "t"})

    listing = client.get("/projects", headers=GOOD).json()

    assert [(p["name"], p["file_count"]) for p in listing] == [("Mine", 2)]


def test_someone_elses_project_looks_like_it_does_not_exist(client, db):
    db.seed("projects", {"id": "cccccccc-0000-0000-0000-000000000001", "user_id": OTHER, "name": "Theirs", "created_at": "t", "updated_at": "t"})
    theirs = "cccccccc-0000-0000-0000-000000000001"

    assert client.get(f"/projects/{theirs}", headers=GOOD).status_code == 404
    assert client.delete(f"/projects/{theirs}", headers=GOOD).status_code == 404
    assert client.put(f"/projects/{theirs}/files", files=upload(("a.py", b"x")), headers=GOOD).status_code == 404
    assert client.post(f"/projects/{theirs}/analyze", headers=GOOD).status_code == 404
    assert client.get("/projects/not-a-uuid", headers=GOOD).status_code == 404


def test_a_project_can_be_renamed_and_have_its_goal_cleared(client):
    project = make(client, "Old", primary_goal="Security")

    changed = client.patch(f"/projects/{project['id']}", json={"name": "New", "primary_goal": ""}, headers=GOOD).json()

    assert changed["name"] == "New" and changed["primary_goal"] is None


def test_renaming_onto_another_projects_name_is_a_conflict(client):
    make(client, "One")
    two = make(client, "Two")

    assert client.patch(f"/projects/{two['id']}", json={"name": "one"}, headers=GOOD).status_code == 409


def test_a_blank_rename_is_refused(client):
    project = make(client)

    assert client.patch(f"/projects/{project['id']}", json={"name": " "}, headers=GOOD).status_code == 400


def test_deleting_a_project_removes_its_files_but_keeps_its_history(client, db):
    project = make(client)
    client.put(f"/projects/{project['id']}/files", files=upload(("a.py", b"x = 1\n")), headers=GOOD)
    db.seed("analyses", {"id": "an1", "user_id": ME, "project_id": project["id"]})

    assert client.delete(f"/projects/{project['id']}", headers=GOOD).status_code == 204

    assert db.tables["project_files"] == []
    assert db.tables["analyses"][0]["project_id"] is None


# ---------------------------------------------------------------- files


def test_files_are_saved_with_their_paths_and_listed(client):
    project = make(client)

    saved = client.put(
        f"/projects/{project['id']}/files",
        files=upload(("src/a.py", b"x = 1\n"), ("b.ts", b"export const y = 2;\n")),
        headers=GOOD,
    ).json()

    assert [(f["path"], f["language"]) for f in saved["files"]] == [("b.ts", "typescript"), ("src/a.py", "python")]
    detail = client.get(f"/projects/{project['id']}", headers=GOOD).json()
    assert [f["path"] for f in detail["files"]] == ["b.ts", "src/a.py"] and detail["file_count"] == 2


def test_saving_a_file_again_replaces_it(client):
    project = make(client)
    url = f"/projects/{project['id']}/files"
    client.put(url, files=upload(("a.py", b"x = 1\n")), headers=GOOD)

    client.put(url, files=upload(("a.py", b"x = 22\n")), headers=GOOD)

    content = client.get(f"/projects/{project['id']}/file", params={"path": "a.py"}, headers=GOOD).json()
    assert content["content"] == "x = 22\n"
    assert client.get(f"/projects/{project['id']}", headers=GOOD).json()["file_count"] == 1


def test_a_bad_file_is_reported_and_the_good_ones_are_still_saved(client):
    project = make(client)

    body = client.put(
        f"/projects/{project['id']}/files",
        files=upload(("ok.py", b"x = 1\n"), ("../evil.py", b"x"), ("bin.py", b"\xff\xfe")),
        headers=GOOD,
    ).json()

    assert [f["path"] for f in body["files"]] == ["ok.py"]
    assert {r["path"] for r in body["rejected"]} == {"../evil.py", "bin.py"}


def test_a_project_cannot_hold_more_files_than_a_review_allows(client, monkeypatch):
    monkeypatch.setattr(projects_store, "MAX_PROJECT_FILES", 2)
    project = make(client)
    url = f"/projects/{project['id']}/files"
    client.put(url, files=upload(("a.py", b"x"), ("b.py", b"x")), headers=GOOD)

    response = client.put(url, files=upload(("c.py", b"x")), headers=GOOD)

    assert response.status_code == 400
    assert client.put(url, files=upload(("a.py", b"changed")), headers=GOOD).status_code == 200  # replacing is fine


def test_a_project_cannot_hold_more_code_than_a_review_allows(client, monkeypatch):
    monkeypatch.setattr(projects_store, "MAX_PROJECT_BYTES", 10)
    project = make(client)

    response = client.put(f"/projects/{project['id']}/files", files=upload(("a.py", b"x = 1\n" * 5)), headers=GOOD)

    assert response.status_code == 413


def test_a_file_can_be_read_and_removed(client):
    project = make(client)
    client.put(f"/projects/{project['id']}/files", files=upload(("src/a.py", b"x = 1\n")), headers=GOOD)
    base = f"/projects/{project['id']}/file"

    assert client.get(base, params={"path": "src/a.py"}, headers=GOOD).json()["content"] == "x = 1\n"
    assert client.delete(base, params={"path": "src/a.py"}, headers=GOOD).status_code == 204
    assert client.get(base, params={"path": "src/a.py"}, headers=GOOD).status_code == 404
    assert client.delete(base, params={"path": "src/a.py"}, headers=GOOD).status_code == 404


# ---------------------------------------------------------------- analyze


def test_analyzing_reviews_the_saved_files_with_the_projects_context_and_saves_it_to_the_project(client, monkeypatch):
    project = make(client, "Auth Service", primary_goal="Security", framework="FastAPI")
    client.put(f"/projects/{project['id']}/files", files=upload(("a.py", b"x = 1\n"), ("b.py", b"y = 2\n")), headers=GOOD)
    seen = {}

    def review(files, context=None):
        seen["paths"] = [f.path for f in files]
        seen["context"] = context
        return ProjectReviewResult(files=[])

    def save(files, result, context=None, user_id=None, project_id=None, version_id=None):
        seen["saved"] = (user_id, project_id, context.project_name)
        seen["version_id"] = version_id
        return "analysis-1"

    monkeypatch.setattr(project_routes, "review_project", review)
    monkeypatch.setattr(project_routes, "save_project_analysis", save)

    response = client.post(f"/projects/{project['id']}/analyze", headers=GOOD)

    assert response.status_code == 200 and response.json()["analysis_id"] == "analysis-1"
    assert seen["paths"] == ["a.py", "b.py"]
    assert (seen["context"].primary_goal, seen["context"].framework) == ("Security", "FastAPI")
    assert seen["saved"] == (ME, project["id"], "Auth Service")
    # The analysis is tied to the version of the files it ran on.
    assert seen["version_id"] == client.get(f"/projects/{project['id']}", headers=GOOD).json()["head_version_id"] is not None


def test_a_project_with_no_files_cannot_be_analyzed(client, monkeypatch):
    project = make(client)
    monkeypatch.setattr(project_routes, "review_project", lambda *a, **k: pytest.fail("nothing to review"))

    response = client.post(f"/projects/{project['id']}/analyze", headers=GOOD)

    assert response.status_code == 400 and "Add at least one file" in response.json()["detail"]
