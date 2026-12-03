import hashlib
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import app.db.repository as repository
import app.routes.review as review_routes
from app.config import MODEL_NAME, normalize_supabase_url
from app.db import rows
from app.llm.schemas import Issue, IssueLocation, ReviewResult
from app.pipeline import ProjectFile, review_project
from main import app


class FakeSupabase:
    """Records inserts and deletes, in order, so tests can check what was saved and how it links."""

    def __init__(self, fail_on: str | None = None):
        self.calls = []
        self.fail_on = fail_on

    def table(self, name):
        return _Query(self, name)

    def inserts(self, table):
        return [payload for op, name, payload in self.calls if op == "insert" and name == table]

    @property
    def tables_in_order(self):
        return [name for op, name, _ in self.calls if op == "insert"]


class _Query:
    def __init__(self, db, name):
        self.db, self.name, self.op, self.payload = db, name, None, None

    def insert(self, payload):
        self.op, self.payload = "insert", payload
        return self

    def delete(self):
        self.op = "delete"
        return self

    def eq(self, column, value):
        self.payload = (column, value)
        return self

    def execute(self):
        if self.op == "insert" and self.db.fail_on == self.name:
            raise RuntimeError("database refused the insert")
        self.db.calls.append((self.op, self.name, self.payload))
        return SimpleNamespace(data=[])


@pytest.fixture
def db(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(repository, "SAVE_ANALYSES", True)
    monkeypatch.setattr(repository, "get_supabase", lambda: fake)
    return fake


@pytest.fixture(autouse=True)
def fake_llm(monkeypatch):
    def review(source, language, path=None, summary=None, related=None, context=None):
        locations = [IssueLocation(file="b.py", line=1)] if path == "a.py" else []
        issue = Issue(
            line=1, category="logic", severity="warning", message=f"about {path}", suggestion="fix",
            related_locations=locations,
        )
        return ReviewResult(issues=[issue], summary=f"reviewed {path}")

    monkeypatch.setattr("app.pipeline._review_one", review)
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", False)


USER_ID = "user-1"
A_SOURCE = "import b\nfrom .gone import x\n"  # one resolved import, one that matches no uploaded file
B_SOURCE = "def f():\n    return 1\n"
FILES = [
    ProjectFile("a.py", A_SOURCE),
    ProjectFile("b.py", B_SOURCE),
    ProjectFile("broken.py", error="File must be UTF-8 text."),
]


def save_project(files=FILES):
    result = review_project(files)
    return result, repository.save_project_analysis(files, result, user_id=USER_ID)


def test_a_project_is_saved_parents_first_and_every_row_points_at_its_parent(db):
    result, analysis_id = save_project()

    assert analysis_id is not None
    assert db.tables_in_order == ["analyses", "file_reviews", "issues", "project_issues"]

    analysis = db.inserts("analyses")[0]
    assert analysis["id"] == analysis_id
    assert (analysis["source_kind"], analysis["file_count"], analysis["model"]) == ("files", 3, MODEL_NAME)
    assert analysis["stats"]["total_files"] == 3 and analysis["stats"]["failed_files"] == 1
    assert [n["path"] for n in analysis["graph"]["nodes"]] == ["a.py", "b.py"]
    assert analysis["graph"]["unresolved"] == {"a.py": [".gone"]}

    file_rows = db.inserts("file_reviews")[0]
    assert [r["path"] for r in file_rows] == ["a.py", "b.py", "broken.py"]
    assert {r["analysis_id"] for r in file_rows} == {analysis_id}
    assert len({r["id"] for r in file_rows}) == 3

    issue_rows = db.inserts("issues")[0]
    a_row = file_rows[0]
    assert {r["file_review_id"] for r in issue_rows} <= {r["id"] for r in file_rows}
    assert [r["file_review_id"] for r in issue_rows if r["message"] == "about a.py"] == [a_row["id"]]

    project_rows = db.inserts("project_issues")[0]
    assert [(r["origin"], r["category"], r["files"]) for r in project_rows] == [("static", "dependencies", ["a.py"])]
    assert {r["analysis_id"] for r in project_rows} == {analysis_id}
    assert result.project is not None


def test_file_rows_carry_hash_line_count_related_files_and_never_the_source_by_default(db):
    save_project()
    a, b, broken = db.inserts("file_reviews")[0]

    assert a["source_hash"] == hashlib.sha256(A_SOURCE.encode()).hexdigest()
    assert (a["line_count"], a["language"], a["status"], a["summary"]) == (2, "python", "ok", "reviewed a.py")
    assert a["related"] == [{"path": "b.py", "direction": "imports", "names": []}]
    assert a["source_text"] is None and b["source_text"] is None
    assert (broken["status"], broken["error"]) == ("error", "File must be UTF-8 text.")
    assert (broken["source_hash"], broken["line_count"], broken["language"]) == (None, None, None)


def test_issue_rows_hold_plain_values_and_the_files_an_issue_involves(db):
    save_project()
    issue = next(r for r in db.inserts("issues")[0] if r["message"] == "about a.py")

    assert (issue["line"], issue["category"], issue["severity"], issue["suggestion"]) == (1, "logic", "warning", "fix")
    assert issue["related_locations"] == [{"file": "b.py", "line": 1}]
    assert issue["id"]  # ids are generated in code, so the tables need no default


def test_source_text_is_stored_only_when_enabled_and_never_for_rejected_files(db, monkeypatch):
    monkeypatch.setattr(repository, "STORE_SOURCE_TEXT", True)
    save_project()
    a, b, broken = db.inserts("file_reviews")[0]

    assert (a["source_text"], b["source_text"]) == (A_SOURCE, B_SOURCE)
    assert broken["source_text"] is None


def test_a_repeated_path_gets_a_suffix_so_the_unique_constraint_holds(db):
    save_project([ProjectFile("a.py", "x = 1\n"), ProjectFile("a.py", error="Duplicate path in upload.")])

    assert [r["path"] for r in db.inserts("file_reviews")[0]] == ["a.py", "a.py (duplicate 1)"]


def test_empty_batches_are_not_sent(db):
    save_project([ProjectFile("c.py", "x = 1\n")])  # one clean-ish file, no project issues

    assert "project_issues" not in db.tables_in_order


def test_a_failure_part_way_removes_the_partly_saved_analysis(monkeypatch):
    broken = FakeSupabase(fail_on="issues")
    monkeypatch.setattr(repository, "SAVE_ANALYSES", True)
    monkeypatch.setattr(repository, "get_supabase", lambda: broken)

    _, analysis_id = save_project()

    assert analysis_id is None
    inserted = broken.inserts("analyses")[0]["id"]
    assert ("delete", "analyses", ("id", inserted)) in broken.calls  # children go with it (cascade)
    assert "project_issues" not in broken.tables_in_order


def test_a_failure_on_the_first_insert_needs_no_cleanup(monkeypatch):
    broken = FakeSupabase(fail_on="analyses")
    monkeypatch.setattr(repository, "SAVE_ANALYSES", True)
    monkeypatch.setattr(repository, "get_supabase", lambda: broken)

    _, analysis_id = save_project()

    assert analysis_id is None and broken.calls == []


def test_nothing_is_saved_when_disabled_unconfigured_or_the_client_cannot_be_built(monkeypatch):
    calls = []

    def build():
        calls.append("built")
        return FakeSupabase()

    monkeypatch.setattr(repository, "get_supabase", build)
    monkeypatch.setattr(repository, "SAVE_ANALYSES", False)
    assert save_project()[1] is None and calls == []  # disabled: the client isn't even created

    monkeypatch.setattr(repository, "SAVE_ANALYSES", True)
    monkeypatch.setattr(repository, "get_supabase", lambda: None)
    assert save_project()[1] is None  # no URL or key configured

    def explode():
        raise ValueError("Invalid API key")

    monkeypatch.setattr(repository, "get_supabase", explode)
    assert save_project()[1] is None  # saving never raises into the request


def test_a_single_review_is_saved_as_a_one_file_analysis(db):
    result = ReviewResult(
        summary="Fine.",
        issues=[Issue(line=2, category="naming", severity="info", message="vague", suggestion=None)],
    )

    analysis_id = repository.save_single_review(
        path=rows.SNIPPET_PATH, language="python", source="a = 1\nb = 2\n", result=result, source_kind="snippet",
        user_id=USER_ID,
    )

    analysis = db.inserts("analyses")[0]
    assert analysis["id"] == analysis_id
    assert (analysis["source_kind"], analysis["file_count"], analysis["graph"], analysis["project_summary"]) == (
        "snippet", 1, {}, None,
    )
    assert analysis["stats"]["total_issues"] == 1 and analysis["stats"]["issues_by_severity"] == {"info": 1}
    (file_row,) = db.inserts("file_reviews")[0]
    assert (file_row["path"], file_row["line_count"], file_row["status"]) == ("Pasted snippet", 2, "ok")
    assert db.tables_in_order == ["analyses", "file_reviews", "issues"]


# ---------------------------------------------------------------- row helpers and config


def test_unique_paths_only_renames_repeats():
    assert rows.unique_paths(["a", "b", "a", "a", "b"]) == ["a", "b", "a (duplicate 1)", "a (duplicate 2)", "b (duplicate 1)"]


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("https://abc.supabase.co", "https://abc.supabase.co"),
        ("https://abc.supabase.co/", "https://abc.supabase.co"),
        ("https://abc.supabase.co/rest/v1/", "https://abc.supabase.co"),  # the REST URL pasted by mistake
        ("  https://abc.supabase.co/rest/v1  ", "https://abc.supabase.co"),
        ("", None),
        (None, None),
        ("abc.supabase.co", None),  # no scheme
    ],
)
def test_the_supabase_url_is_reduced_to_the_project_root(raw, expected):
    assert normalize_supabase_url(raw) == expected


# ---------------------------------------------------------------- routes


@pytest.fixture
def client():
    return TestClient(app)


def upload(*files):
    return [("files", (name, content, "text/plain")) for name, content in files]


def test_the_project_route_saves_what_it_reviewed_and_returns_the_analysis_id(client, monkeypatch):
    saved = {}

    def capture(files, result, context=None, user_id=None):
        saved["paths"] = [f.path for f in files]
        saved["reviews"] = len(result.files)
        return "analysis-123"

    monkeypatch.setattr(review_routes, "save_project_analysis", capture)

    response = client.post("/review/project", files=upload(("src/a.py", b"x = 1\n"), ("src/b.py", b"y = 2\n")))

    assert response.json()["analysis_id"] == "analysis-123"
    assert saved == {"paths": ["src/a.py", "src/b.py"], "reviews": 2}


def test_a_failed_save_never_changes_the_review_response(client, monkeypatch):
    monkeypatch.setattr(review_routes, "save_project_analysis", lambda files, result, context=None, user_id=None: None)

    response = client.post("/review/project", files=upload(("a.py", b"x = 1\n")))

    assert response.status_code == 200
    assert response.json()["analysis_id"] is None and response.json()["files"][0]["status"] == "ok"


def test_snippet_and_single_file_reviews_are_saved_too(client, monkeypatch):
    saved = []
    monkeypatch.setattr(review_routes, "review_code", lambda source, language, context=None: ReviewResult(issues=[], summary="ok"))
    monkeypatch.setattr(review_routes, "save_single_review", lambda **kwargs: saved.append(kwargs))

    snippet = client.post("/review", json={"source": "x = 1\n", "language": "python"})
    single = client.post("/review/file", files={"file": ("calc.py", b"y = 2\n", "text/plain")})

    assert snippet.status_code == single.status_code == 200
    # no documents were used, and the stubbed save returned no id
    body = snippet.json()
    assert body.pop("verificationCounts") == {"verified": 0, "review": 0, "unverified": 0}
    assert set(body.pop("issuesByCategory").values()) == {0}
    assert body == {"issues": [], "summary": "ok", "reference": None, "analysis_id": None}
    assert [(s["path"], s["source_kind"], s["language"], s["source"]) for s in saved] == [
        ("Pasted snippet", "snippet", "python", "x = 1\n"),
        ("calc.py", "files", "python", "y = 2\n"),
    ]


def test_nothing_is_saved_when_the_request_is_rejected(client, monkeypatch):
    saved = []

    def unsupported(source, language, context=None):
        raise ValueError(f"Unsupported language: {language!r}.")

    monkeypatch.setattr(review_routes, "review_code", unsupported)
    monkeypatch.setattr(review_routes, "save_single_review", lambda **kwargs: saved.append(kwargs))

    response = client.post("/review", json={"source": "int main() {}", "language": "c"})

    assert response.status_code == 400 and saved == []


# ---------------------------------------------------------------- which documents a review used


def test_an_analysis_judged_against_documents_records_which(db):
    from app.llm.schemas import ReferenceDocUsed, ReferenceUsed

    files = [ProjectFile("a.py", "x = 1\n")]
    result = review_project(files)
    result.reference = ReferenceUsed(
        documents=[ReferenceDocUsed(id="d1", name="Team standards", kind="standards", chars_used=10, chars_total=30)], truncated=True
    )

    repository.save_project_analysis(files, result, user_id=USER_ID)

    stored = db.inserts("analyses")[0]["reference_docs"]
    assert stored["truncated"] is True and stored["documents"][0]["name"] == "Team standards"
    assert "content" not in str(stored) and "text" not in stored["documents"][0]  # names and sizes, never the text


def test_an_ordinary_analysis_sends_no_documents_column(db):
    save_project()

    assert "reference_docs" not in db.inserts("analyses")[0]  # so it saves on a database that has not been migrated
