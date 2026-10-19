import pytest
from fastapi.testclient import TestClient

import app.routes.review as review_routes
from app.llm.prompts import build_review_prompt
from app.llm.schemas import Issue, ReviewResult
from app.analysis.registry import parse as real_parse
from app.pipeline import ProjectFile, review_project
from app.pipeline import _review_one as real_review_one  # captured before the autouse fixture patches it
from main import app


def fake_review(source, language, path=None, summary=None, related=None, context=None):
    if "BOOM" in source:
        raise RuntimeError("llm exploded")
    issues = [Issue(line=1, category="naming", severity="info", message=f"{language}:{path}", suggestion=None)]
    if "WARN" in source:
        issues.append(Issue(line=2, category="logic", severity="warning", message="w", suggestion=None))
    if "ERR" in source:
        issues.append(Issue(line=3, category="logic", severity="error", message="e", suggestion=None))
    return ReviewResult(issues=issues, summary=f"reviewed {path}")


@pytest.fixture(autouse=True)
def mock_llm(monkeypatch):
    monkeypatch.setattr("app.pipeline._review_one", fake_review)
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", False)  # tests that want it switch it on with a fake client


@pytest.fixture
def client():
    return TestClient(app)


def upload(*files):
    return [("files", (name, content, "text/plain")) for name, content in files]


def test_review_project_keeps_input_order_and_detects_language_per_file():
    result = review_project(
        [ProjectFile("src/a.py", "x = 1"), ProjectFile("web/b.ts", "let y = 1"), ProjectFile("c.js", "var z")]
    )

    assert [(f.path, f.language, f.status) for f in result.files] == [
        ("src/a.py", "python", "ok"),
        ("web/b.ts", "typescript", "ok"),
        ("c.js", "javascript", "ok"),
    ]
    assert result.files[0].summary == "reviewed src/a.py"
    assert result.files[0].issues[0].message == "python:src/a.py"


def test_one_failing_file_does_not_fail_the_project():
    result = review_project([ProjectFile("ok.py", "x = 1"), ProjectFile("bad.py", "BOOM")])

    assert [f.status for f in result.files] == ["ok", "error"]
    assert result.files[1].error == "The review failed. Please try again."  # no internals leaked


def test_unsupported_extension_is_a_per_file_error():
    result = review_project([ProjectFile("notes.txt", "hello"), ProjectFile("ok.py", "x = 1")])

    assert result.files[0].status == "error"
    assert "Cannot detect language" in result.files[0].error
    assert result.files[1].status == "ok"


def test_pre_rejected_files_pass_through_without_review():
    result = review_project([ProjectFile("big.py", error="File too large; limit is 200 KB.")])

    assert result.files[0].status == "error"
    assert result.files[0].error == "File too large; limit is 200 KB."


def test_prompt_names_the_file_only_when_given_a_path():
    assert "File: src/a.py\n" in build_review_prompt("x", "summary", "python", "src/a.py")
    assert "File:" not in build_review_prompt("x", "summary", "python")


def test_route_reviews_files_with_relative_paths(client):
    response = client.post("/review/project", files=upload(("src/a.py", b"x = 1"), ("web/b.ts", b"let y = 1")))

    assert response.status_code == 200
    assert [(f["path"], f["language"], f["status"]) for f in response.json()["files"]] == [
        ("src/a.py", "python", "ok"),
        ("web/b.ts", "typescript", "ok"),
    ]


@pytest.mark.parametrize("name", ["../secret.py", "/etc/passwd.py", "C:/x/a.py"])
def test_route_rejects_unsafe_paths_per_file(client, name):
    response = client.post("/review/project", files=upload((name, b"x = 1"), ("ok.py", b"x = 1")))

    files = response.json()["files"]
    assert response.status_code == 200
    assert files[0]["status"] == "error" and files[0]["error"] == "Invalid file path."
    assert files[1]["status"] == "ok"


def test_route_normalizes_windows_separators_and_dot_prefix(client):
    response = client.post("/review/project", files=upload(("src\\a.py", b"x = 1"), ("./b.py", b"y = 2")))

    assert [f["path"] for f in response.json()["files"]] == ["src/a.py", "b.py"]


def test_route_flags_duplicate_paths(client):
    response = client.post("/review/project", files=upload(("a.py", b"x = 1"), ("./a.py", b"y = 2")))

    files = response.json()["files"]
    assert [f["status"] for f in files] == ["ok", "error"]
    assert files[1]["error"] == "Duplicate path in upload."


def test_route_flags_non_utf8_and_oversized_files_per_file(client, monkeypatch):
    monkeypatch.setattr(review_routes, "MAX_FILE_BYTES", 10)
    response = client.post(
        "/review/project",
        files=upload(("bad.py", b"\xff\xfe\x00"), ("big.py", b"x" * 11), ("ok.py", b"x = 1")),
    )

    files = response.json()["files"]
    assert files[0]["error"] == "File must be UTF-8 text."
    assert files[1]["error"] == "File too large; limit is 0 KB."
    assert files[2]["status"] == "ok"


def test_route_rejects_too_many_files(client, monkeypatch):
    monkeypatch.setattr(review_routes, "MAX_PROJECT_FILES", 2)
    response = client.post("/review/project", files=upload(("a.py", b"1"), ("b.py", b"2"), ("c.py", b"3")))

    assert response.status_code == 400
    assert response.json()["detail"] == "Too many files; limit is 2."


def test_route_rejects_oversized_total_upload(client, monkeypatch):
    monkeypatch.setattr(review_routes, "MAX_PROJECT_BYTES", 10)
    response = client.post("/review/project", files=upload(("a.py", b"x" * 6), ("b.py", b"y" * 6)))

    assert response.status_code == 413


def test_project_result_includes_the_import_graph():
    result = review_project(
        [ProjectFile("src/a.py", "from b import f\n"), ProjectFile("src/b.py", "def f(): pass\n")]
    )

    assert [(e.source, e.target) for e in result.graph.edges] == [("src/a.py", "src/b.py")]
    assert result.graph.clusters == [["src/a.py", "src/b.py"]]


def test_graph_only_contains_files_that_could_be_parsed():
    result = review_project(
        [
            ProjectFile("ok.py", "x = 1\n"),
            ProjectFile("notes.txt", "hello"),
            ProjectFile("big.py", error="File too large; limit is 200 KB."),
            ProjectFile("boom.py", "BOOM\n"),  # parses fine; only its LLM review fails
        ]
    )

    assert [n.path for n in result.graph.nodes] == ["boom.py", "ok.py"]
    assert [f.status for f in result.files] == ["ok", "error", "error", "error"]


def test_graph_nodes_carry_the_severity_counts_of_their_reviews():
    result = review_project(
        [
            ProjectFile("a.py", "WARN ERR ERR\n"),
            ProjectFile("b.py", "x = 1\n"),
            ProjectFile("c.py", "BOOM\n"),
        ]
    )

    counts = {n.path: n.issue_counts.model_dump() for n in result.graph.nodes}
    assert counts["a.py"] == {"error": 1, "warning": 1, "info": 1}
    assert counts["b.py"] == {"error": 0, "warning": 0, "info": 1}
    assert counts["c.py"] == {"error": 0, "warning": 0, "info": 0}  # review failed, nothing to count


def test_no_graph_when_no_file_could_be_parsed():
    result = review_project([ProjectFile("notes.txt", "hello"), ProjectFile("big.py", error="too big")])

    assert result.graph is None
    assert [f.status for f in result.files] == ["error", "error"]


def test_a_graph_failure_never_fails_the_reviews(monkeypatch):
    def broken(_files):
        raise RuntimeError("resolver bug")

    monkeypatch.setattr("app.pipeline.build_graph", broken)

    result = review_project([ProjectFile("a.py", "x = 1\n")])

    assert result.graph is None
    assert [f.status for f in result.files] == ["ok"]


def test_each_file_is_parsed_once_even_though_the_graph_and_the_review_both_need_it(monkeypatch):
    parsed = []

    def counting_parse(source, language):
        parsed.append(language)
        return real_parse(source, language)

    class FakeClient:
        class chat:
            class completions:
                @staticmethod
                def create(**_kwargs):
                    return ReviewResult(issues=[], summary="fine")

    monkeypatch.setattr("app.pipeline._review_one", real_review_one)
    monkeypatch.setattr("app.pipeline.parse", counting_parse)
    monkeypatch.setattr("app.pipeline.get_client", lambda: FakeClient())

    result = review_project([ProjectFile("a.py", "x = 1\n"), ProjectFile("b.ts", "let y = 1;\n")])

    assert len(parsed) == 2
    assert [f.status for f in result.files] == ["ok", "ok"]


def test_route_response_includes_the_graph(client):
    response = client.post(
        "/review/project", files=upload(("src/a.py", b"from b import f\n"), ("src/b.py", b"def f(): pass\n"))
    )

    graph = response.json()["graph"]
    assert [(e["source"], e["target"], e["kind"], e["names"]) for e in graph["edges"]] == [
        ("src/a.py", "src/b.py", "static", ["f"])
    ]
    assert graph["nodes"][0]["issue_counts"] == {"error": 0, "warning": 0, "info": 1}
    assert graph["cycles"] == [] and graph["unresolved"] == {}


# ---------------------------------------------------------------- cross-file behaviour

from types import SimpleNamespace  # noqa: E402

from app.llm.schemas import IssueLocation, ProjectIssueDraft, ProjectPassResult  # noqa: E402
from app.pipeline import _drop_unknown_locations  # noqa: E402

BODY = """\
    total = 0
    for item in items:
        if item > 0:
            total += item * 2
        else:
            total -= 1
    return total
"""


class FakeClient:
    def __init__(self, respond):
        self.calls = []
        self._respond = respond
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        self.calls.append(kwargs)
        return self._respond(kwargs)


def use_client(monkeypatch, respond):
    client = FakeClient(respond)
    monkeypatch.setattr("app.pipeline.get_client", lambda: client)
    return client


def test_each_review_is_given_the_files_it_imports_and_is_imported_by(monkeypatch):
    seen = {}

    def capture(source, language, path=None, summary=None, related=None, context=None):
        seen[path] = related
        return fake_review(source, language, path)

    monkeypatch.setattr("app.pipeline._review_one", capture)

    result = review_project(
        [
            ProjectFile("a.py", "from b import f\n"),
            ProjectFile("b.py", "def f(x):\n    return x\n"),
            ProjectFile("c.py", "y = 1\n"),
        ]
    )

    assert seen["a.py"].files == {"b.py"} and "def f(x)" in seen["a.py"].text
    assert seen["b.py"].files == {"a.py"}
    assert seen["c.py"].text == "" and seen["c.py"].refs == []
    assert [(r.path, r.direction, r.names) for r in result.files[0].related] == [("b.py", "imports", ["f"])]
    assert result.files[2].related == []


def test_a_context_failure_never_fails_a_review(monkeypatch):
    def broken(*_args, **_kwargs):
        raise RuntimeError("context bug")

    monkeypatch.setattr("app.pipeline.build_related_context", broken)

    result = review_project([ProjectFile("a.py", "from b import f\n"), ProjectFile("b.py", "def f(): pass\n")])

    assert [f.status for f in result.files] == ["ok", "ok"]
    assert [f.related for f in result.files] == [[], []]


def test_a_review_that_fails_still_reports_its_neighbours(monkeypatch):
    result = review_project([ProjectFile("a.py", "BOOM\nfrom b import f\n"), ProjectFile("b.py", "def f(): pass\n")])

    assert result.files[0].status == "error"
    assert [r.path for r in result.files[0].related] == ["b.py"]


def test_locations_in_files_the_model_was_not_shown_are_dropped():
    result = ReviewResult(
        summary="s",
        issues=[
            Issue(
                line=1, category="logic", severity="warning", message="m",
                related_locations=[
                    IssueLocation(file="b.py", line=4),
                    IssueLocation(file="ghost.py", line=1),  # invented
                    IssueLocation(file="a.py", line=2),  # the file under review itself
                ],
            ),
            Issue(line=2, category="naming", severity="info", message="n", related_locations=[IssueLocation(file="x.py")]),
        ],
    )

    cleaned = _drop_unknown_locations(result, allowed={"b.py"}, own_path="a.py")

    assert [loc.file for loc in cleaned.issues[0].related_locations] == ["b.py"]
    assert cleaned.issues[1].related_locations == []


def test_the_real_review_call_sends_cross_file_rules_only_with_context_and_cleans_the_answer(monkeypatch):
    def answer(_kwargs):
        issue = Issue(
            line=1, category="logic", severity="warning", message="m",
            related_locations=[IssueLocation(file="b.py", line=1), IssueLocation(file="ghost.py")],
        )
        return ReviewResult(issues=[issue], summary="s")

    client = use_client(monkeypatch, answer)
    monkeypatch.setattr("app.pipeline._review_one", real_review_one)

    result = review_project([ProjectFile("a.py", "from b import f\n"), ProjectFile("b.py", "def f(x):\n    return x\n")])
    related_call = next(c for c in client.calls if "related_locations" in c["messages"][0]["content"])
    only_a = review_project([ProjectFile("solo.py", "x = 1\n")])

    assert "Related files" in related_call["messages"][1]["content"] and "def f(x)" in related_call["messages"][1]["content"]
    assert [loc.file for loc in result.files[0].issues[0].related_locations] == ["b.py"]  # ghost.py removed
    assert all("timeout" in call for call in client.calls)
    solo_call = client.calls[-1]
    assert "related_locations" not in solo_call["messages"][0]["content"] and "Related files" not in solo_call["messages"][1]["content"]
    assert only_a.files[0].issues[0].related_locations == []


def test_static_project_findings_and_totals_are_reported():
    result = review_project(
        [
            ProjectFile("a.py", "import b\nfrom .gone import x\nWARN\ndef c(items):\n" + BODY),
            ProjectFile("b.py", "import a\nERR\n"),
            ProjectFile("d.py", "def e(items):\n" + BODY),
            ProjectFile("notes.txt", "hello"),
        ]
    )

    issues = result.project.issues
    assert [(i.category.value, i.origin) for i in issues] == [
        ("dependencies", "static"), ("dependencies", "static"), ("duplication", "static"),
    ]
    assert [i.severity.value for i in issues] == ["warning", "info", "info"]
    stats = result.project.stats
    assert (stats.total_files, stats.failed_files) == (4, 1)
    # three per-file info issues + one warning + one error, plus the three project-level ones above
    assert stats.issues_by_severity == {"info": 5, "warning": 2, "error": 1}
    assert stats.total_issues == 8
    assert result.project.summary is None  # the project-level model call is off in this test


def test_the_project_pass_adds_model_findings_and_a_summary(monkeypatch):
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", True)
    drafts = [
        ProjectIssueDraft(severity="warning", category="consistency", message="Mixed error handling.", files=["a.py", "b.py"]),
        ProjectIssueDraft(severity="info", category="architecture", message="Invented path.", files=["a.py", "ghost.py"]),
        ProjectIssueDraft(severity="info", category="architecture", message="Only one file.", files=["a.py"]),
        ProjectIssueDraft(severity="info", category="duplication", message="Repeats a static one.", files=["a.py", "b.py"]),
    ]
    client = use_client(monkeypatch, lambda _kwargs: ProjectPassResult(summary="  Looks coherent.  ", issues=drafts))

    result = review_project(
        [
            ProjectFile("a.py", "import b\ndef c(items):\n" + BODY),
            ProjectFile("b.py", "def f(items):\n" + BODY),  # identical body -> a static duplication finding
        ]
    )

    assert result.project.summary == "Looks coherent."
    llm = [i for i in result.project.issues if i.origin == "llm"]
    assert [(i.category.value, i.files) for i in llm] == [("consistency", ["a.py", "b.py"])]  # the others were dropped
    assert [i.category.value for i in result.project.issues if i.origin == "static"] == ["duplication"]
    prompt = client.calls[0]["messages"][1]["content"]
    assert "a.py -> b.py" in prompt and "- a.py (python)" in prompt


def test_a_model_finding_that_repeats_a_static_one_is_dropped(monkeypatch):
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", True)
    repeat = ProjectIssueDraft(severity="warning", category="dependencies", message="They import each other.", files=["b.py", "a.py"])
    use_client(monkeypatch, lambda _kwargs: ProjectPassResult(summary="s", issues=[repeat]))

    result = review_project([ProjectFile("a.py", "import b\n"), ProjectFile("b.py", "import a\n")])

    assert [i.origin for i in result.project.issues] == ["static"]  # the cycle finding only


def test_a_project_pass_failure_leaves_the_static_findings_and_reviews_intact(monkeypatch):
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", True)

    def explode(_kwargs):
        raise RuntimeError("model down")

    use_client(monkeypatch, explode)

    result = review_project([ProjectFile("a.py", "import b\n"), ProjectFile("b.py", "import a\n")])

    assert [f.status for f in result.files] == ["ok", "ok"]
    assert result.project.summary is None
    assert [i.origin for i in result.project.issues] == ["static"]


def test_the_project_pass_is_skipped_for_fewer_than_two_reviewed_files_and_when_disabled(monkeypatch):
    client = use_client(monkeypatch, lambda _kwargs: ProjectPassResult(summary="s", issues=[]))

    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", True)
    review_project([ProjectFile("a.py", "x = 1\n"), ProjectFile("b.py", "BOOM\n")])  # only one review succeeds
    review_project([ProjectFile("a.py", "x = 1\n")])
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", False)
    review_project([ProjectFile("a.py", "x = 1\n"), ProjectFile("b.py", "y = 2\n")])

    assert client.calls == []


def test_route_response_includes_project_findings_and_related_files(client):
    response = client.post(
        "/review/project",
        files=upload(("src/a.py", b"import b\n"), ("src/b.py", b"import a\n"), ("src/c.py", b"x = 1\n")),
    )

    body = response.json()
    assert body["project"]["stats"]["total_files"] == 3
    assert [i["category"] for i in body["project"]["issues"]] == ["dependencies"]
    assert [(r["path"], r["direction"]) for r in body["files"][0]["related"]] == [("src/b.py", "imports"), ("src/b.py", "imported_by")]
    assert body["files"][2]["related"] == []
