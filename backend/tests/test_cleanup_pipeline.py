from types import SimpleNamespace

import pytest

from app.config import MAX_INFO_PER_FILE, MAX_ISSUES_PER_FILE, MAX_PROJECT_ISSUES, _env_int
from app.llm.schemas import Issue, ProjectIssueDraft, ProjectPassResult, ReviewResult
from app.pipeline import ProjectFile, review_code, review_project


DISTINCT = [
    "Unhandled None return from fetch_user crashes the caller",
    "Retry loop never sleeps between attempts and hammers the server",
    "Password compared with == instead of a constant-time check",
    "Temporary file is opened but never closed on the error path",
    "Pagination offset is off by one for the last page",
    "Cache key ignores the tenant, so tenants can read each other's data",
    "Division by zero when the list of scores is empty",
    "Timezone-naive datetime compared with an aware one",
]


def make_issue(line, message, severity="info", category="logic"):
    return Issue(line=line, category=category, severity=severity, message=message, suggestion=None)


class FakeClient:
    def __init__(self, review_issues, project_issues=()):
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))
        self._review_issues, self._project_issues = list(review_issues), list(project_issues)

    def _create(self, **kwargs):
        if kwargs["response_model"] is ProjectPassResult:
            return ProjectPassResult(summary="s", issues=list(self._project_issues))
        return ReviewResult(issues=list(self._review_issues), summary="ok")


def use(monkeypatch, client):
    monkeypatch.setattr("app.pipeline.get_client", lambda: client)


SOURCE = "def f(a):\n    return a\n"  # two lines


def test_a_review_comes_back_cleaned_capped_and_without_invented_lines(monkeypatch):
    noisy = [make_issue(n, f"distinct finding {n} about thing{n}") for n in range(1, 3)]
    noisy += [make_issue(40, "points far past the end of a two line file", "error")]
    noisy += [make_issue(1, "Function f has a vague name", "warning"), make_issue(1, "The function f has a vague name.", "info")]
    use(monkeypatch, FakeClient(noisy))

    result = review_code(SOURCE, "python")

    lines = [i.line for i in result.issues]
    assert 40 not in lines  # past the end of the file
    assert sum("vague name" in i.message for i in result.issues) == 1  # duplicate wording collapsed
    assert len(result.issues) <= MAX_ISSUES_PER_FILE


def test_a_review_never_returns_more_than_the_configured_number_of_issues(monkeypatch):
    many = [make_issue(1 + n % 2, DISTINCT[n], "warning") for n in range(MAX_ISSUES_PER_FILE + 2)]
    use(monkeypatch, FakeClient(many))

    assert len(review_code(SOURCE, "python").issues) == MAX_ISSUES_PER_FILE


def test_project_reviews_are_cleaned_per_file(monkeypatch):
    use(monkeypatch, FakeClient([make_issue(9, "beyond the end"), make_issue(1, "kept")]))
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", False)

    result = review_project([ProjectFile("a.py", SOURCE), ProjectFile("b.py", SOURCE)])

    assert [[i.message for i in f.issues] for f in result.files] == [["kept"], ["kept"]]


def test_the_project_pass_is_deduplicated_and_capped_but_static_findings_are_not(monkeypatch):
    drafts = [
        ProjectIssueDraft(severity="warning", category="consistency", message="Error handling differs between modules.", files=["a.py", "b.py"]),
        ProjectIssueDraft(severity="info", category="consistency", message="Error handling is inconsistent between modules.", files=["a.py", "b.py"]),
    ] + [
        ProjectIssueDraft(severity="info", category="architecture", message=DISTINCT[n], files=["a.py", "b.py"])
        for n in range(MAX_PROJECT_ISSUES + 2)
    ]
    use(monkeypatch, FakeClient([], drafts))
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", True)

    result = review_project([ProjectFile("a.py", "import b\n" + SOURCE), ProjectFile("b.py", "import a\n" + SOURCE)])

    by_origin = {o: [i for i in result.project.issues if i.origin == o] for o in ("static", "llm")}
    assert [i.category.value for i in by_origin["static"]] == ["dependencies"]  # the cycle, untouched
    assert len(by_origin["llm"]) == MAX_PROJECT_ISSUES
    assert sum(i.category.value == "consistency" for i in by_origin["llm"]) == 1  # the two wordings collapsed


@pytest.mark.parametrize("raw, expected", [(None, 6), ("", 6), ("  ", 6), ("3", 3), (" 10 ", 10)])
def test_issue_limits_are_parsed_with_a_default(monkeypatch, raw, expected):
    if raw is None:
        monkeypatch.delenv("X_LIMIT", raising=False)
    else:
        monkeypatch.setenv("X_LIMIT", raw)

    assert _env_int("X_LIMIT", 6) == expected


@pytest.mark.parametrize("raw", ["0", "-2", "many", "1.5"])
def test_invalid_limits_fail_at_startup_with_the_variable_name(monkeypatch, raw):
    monkeypatch.setenv("X_LIMIT", raw)

    with pytest.raises(ValueError, match="X_LIMIT"):
        _env_int("X_LIMIT", 6)


def test_low_priority_findings_are_limited_but_real_problems_are_not(monkeypatch):
    findings = [make_issue(1 + n % 2, DISTINCT[n], "info") for n in range(5)]
    findings += [make_issue(2, DISTINCT[5], "warning"), make_issue(1, DISTINCT[6], "error")]
    use(monkeypatch, FakeClient(findings))

    result = review_code(SOURCE, "python")

    severities = [i.severity.value for i in result.issues]
    assert severities.count("info") == MAX_INFO_PER_FILE
    assert "error" in severities and "warning" in severities  # never traded away for the cap


def test_a_model_finding_that_restates_the_static_cycle_in_other_words_is_dropped(monkeypatch):
    restated = ProjectIssueDraft(
        severity="warning", category="architecture", files=["a.py", "b.py"],
        message="Circular import between a.py and b.py creates a fragile dependency graph.",
    )
    different = ProjectIssueDraft(
        severity="warning", category="logic", files=["a.py", "b.py"],
        message="Both modules swallow exceptions from the parser and return an empty result.",
    )
    use(monkeypatch, FakeClient([], [restated, different]))
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", True)

    result = review_project([ProjectFile("a.py", "import b\n" + SOURCE), ProjectFile("b.py", "import a\n" + SOURCE)])

    llm = [i for i in result.project.issues if i.origin == "llm"]
    assert [i.category.value for i in llm] == ["logic"]  # the restated cycle is gone, the new finding stays
