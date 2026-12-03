"""The Results API's finding contract: verification status (BE-RESULTS-03) and categories (BE-RESULTS-04)."""

import uuid

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError
from pydantic import ValidationError

import app.auth as auth
import app.db.repository as repository
import app.pipeline as pipeline
from app.analysis.registry import parse
from app.analysis.relations import GraphEdge, ProjectGraph
from app.db import history, rows, store
from app.llm.schemas import (
    FILE_CATEGORIES,
    PROJECT_CATEGORIES,
    FindingCategory,
    Issue,
    IssueDraft,
    IssueLocation,
    ProjectIssue,
    ProjectIssueDraft,
    ProjectPassResult,
    ProjectStats,
    ReviewDraft,
    VerificationStatus,
)
from app.llm.verification import classify_issue, classify_project_issue
from main import app
from tests.fake_supabase import FakeSupabase

CANONICAL = [
    "security", "performance", "logic", "complexity", "naming", "style", "best_practice",
    "dependencies", "duplication", "architecture", "consistency", "other",
]
STATUSES = ["verified", "review", "unverified"]
ME = "11111111-1111-1111-1111-111111111111"


def draft(line=1, message="m", category="logic", severity="warning", **more):
    return IssueDraft(line=line, category=category, severity=severity, message=message, **more)


class Model:
    """Stands in for both model calls."""

    def __init__(self, issues=(), project_issues=()):
        self.issues, self.project_issues, self.calls = list(issues), list(project_issues), []
        self.chat = self.completions = self

    def create(self, **kwargs):
        self.calls.append(kwargs)
        if kwargs["response_model"] is ProjectPassResult:
            return ProjectPassResult(summary="s", issues=self.project_issues)
        source = kwargs["messages"][1]["content"]
        return ReviewDraft(summary="s", issues=[issue for marker, issue in self.issues if marker in source])


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(auth, "usage_db", type("Usage", (), {"get_usage_count": staticmethod(lambda _: 0)}))
    app.dependency_overrides[auth.enforce_guest_limit] = lambda: None
    yield TestClient(app)
    app.dependency_overrides.clear()


def use_model(monkeypatch, model):
    monkeypatch.setattr(pipeline, "get_client", lambda: model)
    return model


def classify(issue, source, language="python"):
    return classify_issue(issue, source.splitlines(), parse(source, language)).value


# ---------------------------------------------------------------- the values themselves


def test_the_statuses_and_categories_are_exactly_the_agreed_ones():
    assert [status.value for status in VerificationStatus] == STATUSES
    assert [category.value for category in FindingCategory] == CANONICAL


@pytest.mark.parametrize("bad", ["maybe", "VERIFIED", "", None, 1])
@pytest.mark.parametrize("field", ["verificationStatus", "verification_status"])
def test_an_invalid_verification_status_is_rejected(field, bad):
    with pytest.raises(ValidationError):
        Issue(line=1, category="logic", severity="info", message="m", **{field: bad})
    with pytest.raises(ValidationError):
        ProjectIssue(severity="info", category="other", message="m", files=[], origin="llm", **{field: bad})


def test_a_finding_nobody_classified_is_unverified_and_is_sent_in_camel_case():
    issue = Issue(line=1, category="logic", severity="error", message="m")

    sent = issue.model_dump(mode="json", by_alias=True)

    assert sent["verificationStatus"] == "unverified"
    assert Issue.model_validate(sent) == issue


# ---------------------------------------------------------------- the model cannot set the status


def test_the_model_is_not_offered_a_verification_field_and_one_it_sends_anyway_is_ignored():
    assert "verification" not in str(ReviewDraft.model_json_schema())
    assert "verification" not in str(ProjectPassResult.model_json_schema())

    answer = ReviewDraft.model_validate(
        {"summary": "s", "issues": [{"line": 1, "category": "logic", "severity": "error", "message": "m",
                                     "verificationStatus": "verified", "verification_status": "verified"}]}
    )

    assert not hasattr(answer.issues[0], "verification_status")


def test_each_model_call_is_offered_the_same_categories_as_before():
    file_schema = ReviewDraft.model_json_schema()["$defs"]["IssueDraft"]["properties"]["category"]
    project_schema = ProjectPassResult.model_json_schema()["$defs"]["ProjectIssueDraft"]["properties"]["category"]

    assert file_schema["enum"] == list(FILE_CATEGORIES)
    assert project_schema["enum"] == list(PROJECT_CATEGORIES)


# ---------------------------------------------------------------- how a model finding is classified

SOURCE = "def divide(total, count):\n    return total / count\n"
FAR = SOURCE + "\n" * 10 + "limit = 5\n"


@pytest.mark.parametrize("severity", ["error", "warning", "info"])
def test_severity_does_not_change_the_status(severity):
    assert classify(draft(2, "Fails when count is zero", severity=severity), SOURCE) == "review"
    assert classify(draft(2, "This could go wrong", severity=severity), SOURCE) == "unverified"


@pytest.mark.parametrize(
    ("line", "message", "expected"),
    [
        (2, "Fails when count is zero", "review"),  # names a variable on the line
        (2, "Divide has no guard", "review"),  # a name within the window, whatever its case
        (2, "The `total / count` expression can fail", "review"),  # quotes the code
        (13, "limit is never read", "review"),
        (2, "limit is never read", "unverified"),  # that name is far from the line reported
        (2, "Errors are not handled", "unverified"),
        (2, "This should return None for that case", "unverified"),  # only words every file shares
        (2, "Per count rules: add checks", "unverified"),  # the name of a document is not about the code
        (2, "Unsafe [CWE-369 count]", "unverified"),  # nor is a label
        (200, "count can be zero", "unverified"),  # nothing there to check against
    ],
)
def test_a_finding_is_review_only_when_it_names_the_code_it_points_at(line, message, expected):
    assert classify(draft(line, message), FAR) == expected


def test_a_finding_that_involves_a_linked_file_is_review():
    assert classify(draft(1, "Wrong call", related_locations=[IssueLocation(file="b.py")]), SOURCE) == "review"


def branches(count):
    return "def route(kind):\n" + "".join(f"    if kind == {n}:\n        return {n}\n" for n in range(count))


@pytest.mark.parametrize(
    ("count", "category", "message", "expected"),
    [
        (12, "complexity", "Too many branches to follow", "verified"),
        (12, "complexity", "The cyclomatic complexity is high", "verified"),
        (9, "complexity", "Too many branches to follow", "unverified"),  # complexity 10, at the limit, not over it
        (12, "logic", "Too many branches to follow", "unverified"),  # not a complexity finding
        (12, "complexity", "Takes the wrong thing", "unverified"),  # not about what was measured
    ],
)
def test_a_complexity_finding_is_verified_only_when_the_measurement_agrees(count, category, message, expected):
    assert classify(draft(3, message, category=category), branches(count)) == expected


def test_a_methods_own_complexity_is_measured():
    source = "class Router:\n" + "".join(f"    {line}\n" for line in branches(12).splitlines())

    assert classify(draft(4, "Too complex", category="complexity"), source) == "verified"


def graph(*edges):
    return ProjectGraph(
        nodes=[], edges=[GraphEdge(source=a, target=b, kind="static", line=1) for a, b in edges],
        cycles=[], clusters=[], unresolved={},
    )


def test_a_cross_file_finding_is_review_only_when_its_files_are_linked():
    assert classify_project_issue(["b.py", "a.py"], graph(("a.py", "b.py"))).value == "review"
    assert classify_project_issue(["a.py", "c.py"], graph(("a.py", "b.py"))).value == "unverified"


# ---------------------------------------------------------------- categories


@pytest.mark.parametrize("category", CANONICAL)
def test_every_canonical_category_is_kept_for_both_kinds_of_finding(category):
    assert draft(category=category).category.value == category
    project = ProjectIssueDraft(severity="info", category=category, message="m", files=["a", "b"])
    assert project.category.value == category


@pytest.mark.parametrize(("given", "expected"), [("Best Practice", "best_practice"), ("dependency", "dependencies"),
                                                 ("Duplicated Code", "duplication"), ("reliability", "other")])
def test_other_spellings_are_mapped_and_unknown_words_become_other(given, expected):
    assert draft(category=given).category.value == expected
    assert ProjectIssueDraft(severity="info", category=given, message="m", files=[]).category.value == expected


def test_stored_totals_are_read_back_with_canonical_keys():
    stats = ProjectStats(total_files=1, failed_files=0, total_issues=6,
                         issues_by_category={"logic": 1, "reliability": 2, "standards": 2, "Documentation": 1})

    assert stats.issues_by_category == {"logic": 1, "other": 4, "best_practice": 1}


# ---------------------------------------------------------------- through the API

QUERY = "SELECT name FROM users WHERE deleted_at = NULL;\n"  # a static check finds this: verified


def upload(*files):
    return [("files", (name, content, "text/plain")) for name, content in files]


def mixed_review(client, monkeypatch):
    """A project with all three statuses, a cross-file model finding of each kind and an invented category."""
    use_model(
        monkeypatch,
        Model(
            issues=[
                ("def divide", draft(2, "Fails when count is zero", category="logic")),
                ("def divide", draft(1, "Something feels off", category="reliability", severity="info")),
            ],
            project_issues=[
                ProjectIssueDraft(severity="warning", category="architecture", message="Layers are mixed together.",
                                  files=["a.py", "b.py"]),
                ProjectIssueDraft(severity="info", category="vibes", message="Naming differs across them.",
                                  files=["a.py", "q.sql"]),
            ],
        ),
    )
    response = client.post(
        "/review/project",
        files=upload(("a.py", "from b import helper\n" + SOURCE), ("b.py", "def helper():\n    return 1\n"), ("q.sql", QUERY)),
    )
    assert response.status_code == 200, response.text
    return response.json()


def every_finding(body):
    return [issue for file in body["files"] for issue in file["issues"]] + (body.get("project") or {}).get("issues", [])


def totals(findings, field, keys):
    return {key: sum(issue[field] == key for issue in findings) for key in keys}


def test_a_project_review_returns_statuses_categories_and_matching_totals(client, monkeypatch):
    body = mixed_review(client, monkeypatch)
    findings = every_finding(body)
    by_message = {issue["message"]: issue for issue in findings}

    assert by_message["Fails when count is zero"]["verificationStatus"] == "unverified"  # reported on the import line
    assert by_message["Layers are mixed together."]["verificationStatus"] == "review"  # a.py imports b.py
    assert by_message["Naming differs across them."]["verificationStatus"] == "unverified"
    assert by_message["Naming differs across them."]["category"] == "other"
    assert by_message["Something feels off"]["category"] == "other"
    (sql,) = body["files"][2]["issues"]
    assert sql["verificationStatus"] == "verified"

    assert body["verificationCounts"] == totals(findings, "verificationStatus", STATUSES)
    assert body["issuesByCategory"] == totals(findings, "category", CANONICAL)
    assert sum(body["issuesByCategory"].values()) == len(findings) == body["project"]["stats"]["total_issues"]
    assert body["project"]["stats"]["issues_by_category"] == {k: v for k, v in body["issuesByCategory"].items() if v}


def test_static_project_findings_are_verified(client, monkeypatch):
    use_model(monkeypatch, Model())

    body = client.post(
        "/review/project", files=upload(("a.py", "import b\n"), ("b.py", "import a\n"))
    ).json()

    (cycle,) = body["project"]["issues"]
    assert (cycle["origin"], cycle["category"], cycle["verificationStatus"]) == ("static", "dependencies", "verified")


@pytest.mark.parametrize("route", ["snippet", "file"])
def test_single_file_reviews_have_all_three_statuses_and_totals_without_a_project(client, monkeypatch, route):
    use_model(
        monkeypatch,
        Model(issues=[("SELECT", draft(1, "The users table may be large", category="performance")),
                      ("SELECT", draft(1, "Something feels off", category="reliability"))]),
    )

    if route == "snippet":
        response = client.post("/review", json={"source": QUERY, "language": "sql"})
    else:
        response = client.post("/review/file", files={"file": ("q.sql", QUERY.encode(), "text/plain")})
    body = response.json()

    assert sorted(issue["verificationStatus"] for issue in body["issues"]) == ["review", "unverified", "verified"]
    assert body["verificationCounts"] == {"verified": 1, "review": 1, "unverified": 1}
    assert body["issuesByCategory"] == totals(body["issues"], "category", CANONICAL)
    assert body["issuesByCategory"]["other"] == 1


def test_checks_still_shown_when_the_model_fails_are_verified(client, monkeypatch):
    class Failing(Model):
        def create(self, **kwargs):
            raise RuntimeError("no answer")

    use_model(monkeypatch, Failing())

    body = client.post("/review/project", files=upload(("q.sql", QUERY))).json()

    assert body["verificationCounts"] == {"verified": 1, "review": 0, "unverified": 0}


def test_a_review_with_no_findings_still_has_every_total(client, monkeypatch):
    use_model(monkeypatch, Model())

    body = client.post("/review/project", files=upload(("a.py", "x = 1\n"))).json()

    assert body["verificationCounts"] == {"verified": 0, "review": 0, "unverified": 0}
    assert body["issuesByCategory"] == dict.fromkeys(CANONICAL, 0)


def test_the_api_documents_the_fields():
    schemas = app.openapi()["components"]["schemas"]
    names = [name for name in schemas if name.startswith(("Issue", "ProjectIssue", "ProjectReviewResult", "ReviewResponse"))]
    text = str({name: schemas[name] for name in names})

    for field in ("verificationStatus", "verificationCounts", "issuesByCategory"):
        assert field in text


# ---------------------------------------------------------------- saved analyses


@pytest.fixture
def database(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(store, "get_supabase", lambda: fake)
    monkeypatch.setattr(repository, "get_supabase", lambda: fake)
    monkeypatch.setattr(repository, "SAVE_ANALYSES", True)
    return fake


def reviewed(client, monkeypatch):
    use_model(monkeypatch, Model(issues=[("SELECT", draft(1, "The users table may be large", category="performance"))]))
    files = [pipeline.ProjectFile("q.sql", QUERY)]
    return files, pipeline.review_project(files)


def test_status_survives_saving_and_reading_back(client, monkeypatch, database):
    files, result = reviewed(client, monkeypatch)

    analysis_id = repository.save_project_analysis(files, result, user_id=ME)
    saved = history.get_analysis(ME, analysis_id)

    assert sorted(row["verification_status"] for row in database.tables["issues"]) == ["review", "verified"]
    assert saved.result.verification_counts == result.verification_counts
    assert saved.result.issues_by_category == result.issues_by_category


def test_a_project_findings_status_is_saved(database):
    issue = ProjectIssue(severity="info", category="duplication", message="m", files=["a.py"], origin="static",
                         verification_status="verified")

    (row,) = rows.project_issue_rows("a1", [issue])

    assert row["verification_status"] == "verified"


@pytest.mark.parametrize("stored", [{}, {"verification_status": None}, {"verification_status": "checked"}])
def test_old_or_unreadable_statuses_come_back_unverified_and_the_finding_is_kept(stored):
    analysis = {"id": str(uuid.uuid4()), "graph": None, "project_summary": "s",
                "stats": {"total_files": 1, "failed_files": 0, "total_issues": 2}}
    files = [{"id": "f", "path": "a.py", "status": "ok"}]
    issues = [{"file_review_id": "f", "line": 1, "category": "retired", "severity": "error", "message": "m", **stored}]
    project = [{"severity": "info", "category": "retired", "message": "m", "files": ["a.py"], "origin": "static", **stored}]

    result = history.build_result(analysis, files, issues, project)

    assert [(f.verification_status.value, f.category.value) for f in result.findings()] == [("unverified", "other")] * 2
    assert result.verification_counts.model_dump() == {"verified": 0, "review": 0, "unverified": 2}


class NotMigrated(FakeSupabase):
    """A database whose findings tables have no verification_status column."""

    def __init__(self, error):
        super().__init__()
        self.error = error

    def table(self, name):
        query = super().table(name)
        insert, error = query.insert, self.error

        def checked(data):
            if name in ("issues", "project_issues") and any("verification_status" in row for row in data):
                raise APIError({**error, "details": None, "hint": None})
            return insert(data)

        query.insert = checked
        return query


MISSING = "Could not find the 'verification_status' column of 'issues' in the schema cache"


@pytest.mark.parametrize(
    "error",
    [{"code": "PGRST204", "message": MISSING},
     {"code": "42703", "message": 'column "verification_status" of relation "issues" does not exist'}],
)
def test_saving_to_a_database_without_the_column_keeps_the_analysis(client, monkeypatch, database, error):
    old = NotMigrated(error)
    monkeypatch.setattr(store, "get_supabase", lambda: old)
    monkeypatch.setattr(repository, "get_supabase", lambda: old)
    files, result = reviewed(client, monkeypatch)

    analysis_id = repository.save_project_analysis(files, result, user_id=ME)

    assert analysis_id
    saved = history.get_analysis(ME, analysis_id)
    assert saved.result.verification_counts.model_dump() == {"verified": 0, "review": 0, "unverified": 2}


@pytest.mark.parametrize("error", [{"code": "23514", "message": "violates check constraint"},
                                   {"code": "PGRST204", "message": "Could not find the 'line' column"}])
def test_any_other_database_error_still_fails_the_save_and_leaves_nothing_behind(client, monkeypatch, error):
    broken = NotMigrated(error)
    monkeypatch.setattr(repository, "get_supabase", lambda: broken)
    monkeypatch.setattr(repository, "SAVE_ANALYSES", True)
    files, result = reviewed(client, monkeypatch)

    assert repository.save_project_analysis(files, result, user_id=ME) is None
    assert broken.tables["analyses"] == []
