import pytest
from fastapi.testclient import TestClient

import app.auth as auth
from app.db import history, store
from app.db.errors import NotFound
from main import app
from tests.fake_supabase import FakeSupabase

ME, OTHER = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"
A1, A2, A3 = (f"aaaaaaaa-0000-0000-0000-00000000000{n}" for n in (1, 2, 3))
PROJECT = "bbbbbbbb-0000-0000-0000-000000000001"


@pytest.fixture
def db(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(store, "get_supabase", lambda: fake)
    stats = {"total_files": 2, "failed_files": 0, "total_issues": 3, "issues_by_severity": {"error": 1, "info": 2}, "issues_by_category": {}}
    fake.seed(
        "analyses",
        {"id": A1, "user_id": ME, "created_at": "2026-01-01T10:00:00", "source_kind": "files", "file_count": 2, "stats": stats,
         "graph": None, "project_summary": "Overall fine.", "project_id": PROJECT, "project_name": "Old name", "project": {"name": "Auth Service"}},
        {"id": A2, "user_id": ME, "created_at": "2026-01-02T10:00:00", "source_kind": "snippet", "file_count": 1, "stats": None,
         "graph": None, "project_summary": None, "project_id": None, "project_name": None},
        {"id": A3, "user_id": OTHER, "created_at": "2026-01-03T10:00:00", "source_kind": "files", "file_count": 1, "stats": None,
         "graph": None, "project_summary": None, "project_id": None, "project_name": None},
    )
    fake.seed(
        "file_reviews",
        {"id": "f1", "analysis_id": A1, "path": "b.py", "language": "python", "status": "ok", "error": None, "summary": "B is fine", "related": []},
        {"id": "f2", "analysis_id": A1, "path": "a.py", "language": "python", "status": "ok", "error": None, "summary": "A has issues",
         "related": [{"path": "b.py", "direction": "imports", "names": ["f"]}]},
    )
    fake.seed(
        "issues",
        {"id": "i1", "file_review_id": "f2", "line": 9, "category": "logic", "severity": "error", "message": "Bug", "suggestion": "Fix", "related_locations": [{"file": "b.py", "line": 2}]},
        {"id": "i2", "file_review_id": "f2", "line": 3, "category": "naming", "severity": "info", "message": "Name", "suggestion": None, "related_locations": []},
    )
    fake.seed(
        "project_issues",
        {"id": "p1", "analysis_id": A1, "severity": "warning", "category": "architecture", "message": "Cycle", "suggestion": None, "files": ["a.py", "b.py"], "origin": "static"},
    )
    return fake


# ---------------------------------------------------------------- reads


def test_the_list_holds_only_my_analyses_newest_first(db):
    items, total = history.list_analyses(ME)

    assert [item.id for item in items] == [A2, A1] and total == 2


def test_each_item_carries_counts_and_the_projects_current_name(db):
    items, _ = history.list_analyses(ME)
    by_id = {item.id: item for item in items}

    assert by_id[A1].project_name == "Auth Service"  # not the name it had when it was saved
    assert (by_id[A1].total_issues, by_id[A1].issues_by_severity) == (3, {"error": 1, "info": 2})
    assert by_id[A2].project_id is None and by_id[A2].total_issues == 0  # no stats saved


def test_the_list_can_be_filtered_to_a_project_or_to_no_project(db):
    assert [i.id for i in history.list_analyses(ME, project_id=PROJECT)[0]] == [A1]
    assert [i.id for i in history.list_analyses(ME, project_id="none")[0]] == [A2]


def test_the_list_is_paged_and_still_reports_the_full_total(db):
    items, total = history.list_analyses(ME, limit=1, offset=1)

    assert [i.id for i in items] == [A1] and total == 2


def test_a_saved_analysis_comes_back_in_the_shape_of_a_fresh_review(db):
    saved = history.get_analysis(ME, A1)

    assert saved.id == A1 and saved.result.analysis_id == A1
    assert [f.path for f in saved.result.files] == ["a.py", "b.py"]  # a stable order
    a = saved.result.files[0]
    assert [issue.line for issue in a.issues] == [9, 3] or {issue.line for issue in a.issues} == {3, 9}
    assert a.related[0].path == "b.py"
    assert a.issues[0].related_locations or a.issues[1].related_locations
    assert saved.result.project.issues[0].origin == "static"
    assert saved.result.project.summary == "Overall fine."
    assert saved.result.project.stats.total_issues == 3


def test_a_saved_snippet_has_no_project_section(db):
    db.seed("file_reviews", {"id": "f9", "analysis_id": A2, "path": "Pasted snippet", "language": "python", "status": "ok", "error": None, "summary": "ok", "related": []})

    saved = history.get_analysis(ME, A2)

    assert saved.result.project is None and saved.result.graph is None
    assert [f.path for f in saved.result.files] == ["Pasted snippet"]


def test_someone_elses_analysis_looks_like_it_does_not_exist(db):
    with pytest.raises(NotFound):
        history.get_analysis(ME, A3)
    with pytest.raises(NotFound):
        history.get_analysis(ME, "not-a-uuid")


def test_every_query_is_limited_to_the_caller(db):
    history.list_analyses(ME)
    history.get_analysis(ME, A1)

    first_filters = [filters for table, op, filters in db.queries if table == "analyses"]
    assert all(("eq", "user_id", ME) in filters for filters in first_filters)


def test_a_stored_issue_that_no_longer_validates_is_skipped_not_fatal(db):
    db.seed("issues", {"id": "bad", "file_review_id": "f2", "line": 1, "category": "logic", "severity": "retired-severity", "message": "x", "suggestion": None, "related_locations": []})

    saved = history.get_analysis(ME, A1)

    assert len(saved.result.files[0].issues) == 2


def test_a_stored_issue_with_an_unknown_category_is_kept_not_hidden(db):
    db.seed("issues", {"id": "old", "file_review_id": "f2", "line": 1, "category": "retired-category", "severity": "error", "message": "x", "suggestion": None, "related_locations": []})

    saved = history.get_analysis(ME, A1)

    assert sorted(i.category.value for i in saved.result.files[0].issues) == ["best_practice", "logic", "naming"]


# ---------------------------------------------------------------- delete


def test_deleting_removes_my_analysis_and_its_findings(db):
    history.delete_analysis(ME, A1)

    assert [row["id"] for row in db.tables["analyses"]] == [A2, A3]
    assert db.tables["project_issues"] == []


def test_deleting_someone_elses_analysis_changes_nothing(db):
    with pytest.raises(NotFound):
        history.delete_analysis(ME, A3)

    assert len(db.tables["analyses"]) == 3


# ---------------------------------------------------------------- the routes


@pytest.fixture
def client(db, monkeypatch):
    monkeypatch.setattr(auth, "verify_token", lambda token: ME if token == "good" else None)
    return TestClient(app)


GOOD = {"Authorization": "Bearer good"}


def test_the_routes_need_a_signed_in_user(client):
    assert client.get("/analyses").status_code == 401
    assert client.get(f"/analyses/{A1}").status_code == 401
    assert client.delete(f"/analyses/{A1}").status_code == 401


def test_listing_over_http(client):
    body = client.get("/analyses", headers=GOOD).json()

    assert body["total"] == 2 and [i["id"] for i in body["items"]] == [A2, A1]


def test_opening_one_over_http_and_a_missing_one_is_a_404(client):
    assert client.get(f"/analyses/{A1}", headers=GOOD).json()["result"]["project"]["summary"] == "Overall fine."
    assert client.get(f"/analyses/{A3}", headers=GOOD).status_code == 404


def test_deleting_over_http(client, db):
    assert client.delete(f"/analyses/{A1}", headers=GOOD).status_code == 204
    assert client.delete(f"/analyses/{A1}", headers=GOOD).status_code == 404


def test_an_unconfigured_database_is_a_503(client, monkeypatch):
    monkeypatch.setattr(store, "get_supabase", lambda: None)

    assert client.get("/analyses", headers=GOOD).status_code == 503


def test_page_size_is_bounded(client):
    assert client.get("/analyses?limit=500", headers=GOOD).status_code == 422


def test_a_saved_analysis_says_which_documents_it_was_judged_against(db):
    for row in db.tables["analyses"]:
        if row["id"] == A1:
            row["reference_docs"] = {
                "documents": [{"id": "d1", "name": "Team standards", "kind": "standards", "chars_used": 10, "chars_total": 30}],
                "truncated": True,
            }

    judged, plain = history.get_analysis(ME, A1).result.reference, history.get_analysis(ME, A2).result.reference

    assert judged.truncated and judged.documents[0].name == "Team standards"
    assert plain is None


def test_stored_document_info_that_no_longer_validates_is_ignored(db):
    for row in db.tables["analyses"]:
        if row["id"] == A1:
            row["reference_docs"] = {"documents": "garbage"}

    assert history.get_analysis(ME, A1).result.reference is None
