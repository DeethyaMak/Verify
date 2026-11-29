"""Exporting a saved analysis as a Markdown report."""

import pytest
from fastapi.testclient import TestClient

import app.auth as auth
import app.db.repository as repository
import app.routes.review as review_routes
from app.db import history, store
from app.llm.project_context import ProjectContext
from app.llm.schemas import (
    FileReview,
    Issue,
    IssueLocation,
    ProjectFindings,
    ProjectIssue,
    ProjectReviewResult,
    ReferenceDocUsed,
    ReferenceUsed,
    ReviewResult,
)
from app.pipeline import ProjectFile, compute_stats
from app.reports import export
from app.reports.markdown import code, inline, render_markdown
from main import app
from tests.fake_supabase import FakeSupabase

ME, OTHER = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"
GOOD, THEIRS = {"Authorization": "Bearer mine"}, {"Authorization": "Bearer theirs"}
MISSING = "aaaaaaaa-0000-0000-0000-000000000009"
SECRET_SOURCE = "UNIQUE_SOURCE_LINE = 41\n"


@pytest.fixture
def db(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(store, "get_supabase", lambda: fake)
    monkeypatch.setattr(repository, "get_supabase", lambda: fake)
    monkeypatch.setattr(repository, "SAVE_ANALYSES", True)
    return fake


@pytest.fixture
def client(db, monkeypatch):
    monkeypatch.setattr(auth, "verify_token", lambda token: {"mine": ME, "theirs": OTHER}.get(token))
    return TestClient(app)


def review_result() -> ProjectReviewResult:
    files = [
        FileReview(
            path="src/b.py", language="python", status="ok", summary="B is fine.", issues=[]
        ),
        FileReview(
            path="src/a.py",
            language="python",
            status="ok",
            summary="A has problems.",
            issues=[
                Issue(line=9, category="naming", severity="info", message="Vague name."),
                Issue(
                    line=3,
                    category="security",
                    severity="error",
                    message="SQL injection via string concatenation. [OWASP A05 · CWE-89]",
                    suggestion="Use a parameter:\ncursor.execute(query, (name,))",
                    related_locations=[IssueLocation(file="src/b.py", line=2)],
                ),
            ],
        ),
        FileReview(path="broken.py", language="python", status="error", error="File must be UTF-8 text."),
    ]
    project_issues = [
        ProjectIssue(
            severity="warning", category="architecture", message="Circular import.", suggestion="Move the shared code.",
            files=["src/a.py", "src/b.py"], origin="static",
        )
    ]
    return ProjectReviewResult(
        files=files,
        project=ProjectFindings(summary="Two files, one cycle.", stats=compute_stats(files, project_issues), issues=project_issues),
        reference=ReferenceUsed(
            documents=[ReferenceDocUsed(id="d1", name="Team standards", kind="standards", chars_used=10, chars_total=3000)],
            truncated=True,
        ),
    )


def save(user_id=ME) -> str:
    """Saves through the code the review routes use, so the export is tested against what is really stored."""
    files = [ProjectFile("src/b.py", "x = 1\n"), ProjectFile("src/a.py", SECRET_SOURCE), ProjectFile("broken.py", error="bad")]
    result = review_result()
    context = ProjectContext(project_name="Auth Service", primary_goal="Security", framework="FastAPI")

    class WithReference:
        reference = None

        @staticmethod
        def db_columns():
            return context.db_columns()

    analysis_id = repository.save_project_analysis(files, result, WithReference(), user_id)
    assert analysis_id
    return analysis_id


def export_of(client, analysis_id, headers=GOOD, query="?format=md"):
    return client.get(f"/analyses/{analysis_id}/export{query}", headers=headers)


def row(db, table, **match):
    return next(r for r in db.tables[table] if all(r.get(k) == v for k, v in match.items()))


# ---------------------------------------------------------------- the download


def test_the_owner_gets_a_markdown_download_naming_the_analysis(client):
    analysis_id = save()

    response = export_of(client, analysis_id)

    assert response.status_code == 200
    assert response.headers["content-type"] == "text/markdown; charset=utf-8"
    assert response.headers["content-disposition"] == f'attachment; filename="verify-report-{analysis_id}.md"'
    assert response.headers["cache-control"] == "private, no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert f"- Analysis ID: `{analysis_id}`" in response.text


def test_each_analysis_exports_its_own_findings(client, db):
    first, second = save(), save()
    row(db, "analyses", id=second)["project_name"] = "Second one"

    assert first in export_of(client, first).text and second not in export_of(client, first).text
    assert "# Verify report: Second one" in export_of(client, second).text


def test_exporting_twice_gives_the_same_name_and_the_same_report(client):
    analysis_id = save()

    once, again = export_of(client, analysis_id), export_of(client, analysis_id)

    assert once.content == again.content
    assert once.headers["content-disposition"] == again.headers["content-disposition"]


def test_the_filename_holds_only_the_normalised_id(client):
    analysis_id = save()

    response = export_of(client, analysis_id.upper())

    assert response.headers["content-disposition"] == f'attachment; filename="verify-report-{analysis_id}.md"'
    assert export.report_filename("{" + analysis_id + "}") == f"verify-report-{analysis_id}.md"


def test_the_report_holds_the_findings_failed_files_and_summary_but_no_source(client, db):
    analysis_id = save()
    row(db, "analyses", id=analysis_id)["reference_docs"] = review_result().reference.model_dump(mode="json")

    report = export_of(client, analysis_id).text

    assert "# Verify report: Auth Service" in report
    assert "- Primary goal: Security" in report and "- Framework: FastAPI" in report
    assert "- Files: 3 (1 could not be reviewed)" in report
    assert "| Error | 1 |\n| Warning | 1 |\n| Info | 1 |\n| **Total** | **3** |" in report
    assert "## Files not reviewed\n\n- `broken.py`: File must be UTF-8 text." in report
    assert "Two files, one cycle." in report and "Circular import." in report
    assert "  - Files: `src/a.py`, `src/b.py`" in report
    assert "SQL injection via string concatenation. [OWASP A05 · CWE-89]" in report
    assert "  - Also involves: `src/b.py` line 2" in report
    assert "    ```\n    Use a parameter:\n    cursor.execute(query, (name,))\n    ```" in report
    assert "### `src/b.py` (python)\n\nB is fine.\n\nNo findings." in report
    assert report.index("Vague name.") > report.index("SQL injection")  # errors before suggestions
    assert report.index("### `src/a.py`") < report.index("### `src/b.py`")
    assert "- Team standards (standards): trimmed, 10 of 3,000 characters used" in report
    assert "not a security audit" in report
    assert "UNIQUE_SOURCE_LINE" not in report


# ---------------------------------------------------------------- who may export


def test_a_signed_out_caller_cannot_export(client):
    analysis_id = save()

    assert export_of(client, analysis_id, headers={}).status_code == 401
    assert export_of(client, analysis_id, headers={"Authorization": "Bearer expired"}).status_code == 401


def test_someone_elses_analysis_looks_the_same_as_a_missing_one(client):
    analysis_id = save()

    theirs, missing = export_of(client, analysis_id, headers=THEIRS), export_of(client, MISSING)

    assert theirs.status_code == missing.status_code == 404
    assert theirs.json() == missing.json()
    assert "content-disposition" not in theirs.headers
    assert export_of(client, "not-a-uuid").status_code == 404


@pytest.mark.parametrize("query", ["", "?format=pdf", "?format=MD", "?format=json"])
def test_the_format_must_be_named_and_supported(client, query):
    assert export_of(client, save(), query=query).status_code == 422


# ---------------------------------------------------------------- not a whole report


def assert_refused(response, status, code_):
    assert response.status_code == status
    assert response.json()["code"] == code_ and response.json()["detail"]
    assert response.headers["content-type"] == "application/json"
    assert "content-disposition" not in response.headers


def test_an_analysis_whose_files_are_not_saved_yet_is_not_ready(client, db):
    analysis_id = save()
    db.tables["file_reviews"] = db.tables["file_reviews"][:1]
    db.tables["issues"] = []

    assert_refused(export_of(client, analysis_id), 409, "analysis_not_ready")


@pytest.mark.parametrize("table", ["issues", "project_issues"])
def test_an_analysis_whose_findings_are_not_saved_yet_is_not_ready(client, db, table):
    analysis_id = save()
    db.tables[table] = []

    assert_refused(export_of(client, analysis_id), 409, "analysis_not_ready")


@pytest.mark.parametrize("table", ["issues", "project_issues"])
def test_a_finding_that_cannot_be_read_fails_the_export_instead_of_being_left_out(client, db, table):
    analysis_id = save()
    db.tables[table][0]["severity"] = "retired-severity"

    assert_refused(export_of(client, analysis_id), 500, "report_incomplete")
    assert client.get(f"/analyses/{analysis_id}", headers=GOOD).status_code == 200  # still opens


def test_unreadable_document_details_fail_the_export(client, db):
    analysis_id = save()
    row(db, "analyses", id=analysis_id)["reference_docs"] = {"documents": "nonsense"}

    assert_refused(export_of(client, analysis_id), 500, "report_incomplete")


def test_an_older_analysis_without_stored_totals_still_exports(client, db):
    analysis_id = save()
    row(db, "analyses", id=analysis_id)["stats"] = None

    assert export_of(client, analysis_id).status_code == 200


@pytest.mark.parametrize("broken", ["app.reports.export.render_markdown", "app.db.history._stored_rows"])
def test_an_unexpected_failure_is_an_error_response_not_a_file(client, monkeypatch, broken):
    analysis_id = save()

    def fail(*args):
        raise RuntimeError("secret internal detail")

    monkeypatch.setattr(broken, fail)

    response = export_of(client, analysis_id)

    assert_refused(response, 500, "export_failed")
    assert "secret internal detail" not in response.text


def test_an_unconfigured_database_is_a_503(client, monkeypatch):
    monkeypatch.setattr(store, "get_supabase", lambda: None)

    assert export_of(client, MISSING).status_code == 503


def test_the_filename_header_is_readable_across_origins(client):
    response = export_of(client, save(), headers={**GOOD, "Origin": "http://localhost:5173"})

    assert response.headers["access-control-expose-headers"] == "Content-Disposition"


# ---------------------------------------------------------------- the ids the Results page needs


@pytest.mark.parametrize("route", ["snippet", "file"])
def test_a_saved_single_review_returns_an_id_that_can_be_exported(client, monkeypatch, route):
    monkeypatch.setattr(
        review_routes, "review_code",
        lambda source, language, context=None: ReviewResult(
            issues=[Issue(line=1, category="logic", severity="warning", message="Check this.")], summary="One thing."
        ),
    )
    if route == "snippet":
        reviewed = client.post("/review", json={"source": "x = 1\n", "language": "python"}, headers=GOOD)
    else:
        reviewed = client.post("/review/file", files={"file": ("calc.py", b"y = 2\n", "text/plain")}, headers=GOOD)
    analysis_id = reviewed.json()["analysis_id"]

    assert analysis_id
    assert "Check this." in export_of(client, analysis_id).text


def test_a_guests_review_has_no_id_to_export(client, monkeypatch):
    monkeypatch.setattr(review_routes, "review_code", lambda source, language, context=None: ReviewResult(issues=[], summary="ok"))

    assert client.post("/review", json={"source": "x", "language": "python"}).json()["analysis_id"] is None


# ---------------------------------------------------------------- untrusted text


@pytest.mark.parametrize(
    "text, expected",
    [
        ("<img src=x onerror=alert(1)>", "&lt;img src=x onerror=alert(1)>"),
        ("see <https://evil.example>", "see &lt;https://evil.example>"),
        ("[click here](https://evil.example)", "[click here\\](https://evil.example)"),
        ("![t](https://evil.example/p.png)", "![t\\](https://evil.example/p.png)"),
        ("[ref]: https://evil.example", "[ref\\]: https://evil.example"),
        ("# Not a heading", "\\# Not a heading"),
        ("> not a quote", "\\> not a quote"),
        ("- not a list", "\\- not a list"),
        ("1. not a list", "1\\. not a list"),
        ("line one\n## line two", "line one ## line two"),
        ("**bold** and __init__", "\\*\\*bold\\*\\* and \\_\\_init\\_\\_"),
        ("an unmatched ` tick", "an unmatched \\` tick"),
        ("\\[a](b)", "\\\\[a\\](b)"),
        ("hidden‮text\x00", "hiddentext"),
    ],
)
def test_untrusted_text_cannot_add_structure_html_or_links(text, expected):
    assert inline(text) == expected


@pytest.mark.parametrize(
    "text",
    [
        "Rename max_retries; a < b is fine.",
        "Use `list[str]` and `a[0](x)` here. [CWE-89]",
        "`<script>` must be escaped. [OWASP A05 · CWE-79 · CERT IDS00-J]",
    ],
)
def test_ordinary_findings_stay_readable(text):
    assert inline(text) == text


def test_a_path_with_backticks_stays_inside_its_code_span():
    assert code("a`b.py") == "``a`b.py``"
    assert code("`x`") == "`` `x` ``"


def test_a_suggestion_cannot_close_its_code_block(db):
    saved = history.get_analysis(ME, save())
    saved.result.files[1].issues[0].suggestion = "```\n# escaped?\n```"
    assert saved.result.files[2].path == "src/b.py"
    saved.result.files[2].issues = [
        Issue(line=1, category="logic", severity="error", message="m", suggestion="````\n<b>x</b>\n````")
    ]

    report = render_markdown(saved)

    assert "    `````\n    ````\n    <b>x</b>\n    ````\n    `````" in report
