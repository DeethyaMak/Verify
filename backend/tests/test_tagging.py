from types import SimpleNamespace

import pytest

from app.llm.schemas import Issue, ProjectPassResult, ReviewResult
from app.llm.standards import CERT_RULES, CWE_IDS, OWASP_TOP_10
from app.llm.tagging import RULES, TAGGABLE_CATEGORIES, tag_for, tag_issue, tag_issues
from app.pipeline import review_code


def issue(message: str, category: str = "security", line: int = 1) -> Issue:
    return Issue(line=line, category=category, severity="error", message=message)


# ------------------------------------------------------------------ the table
@pytest.mark.parametrize(
    "language, message, expected",
    [
        ("python", "SQL injection via string concatenation in find_orders.", "OWASP A05 · CWE-89"),
        ("python", "Query built by concatenating user input.", "OWASP A05 · CWE-89"),
        ("java", "SQL injection vulnerability: query built via string concatenation with user input.", "OWASP A05 · CWE-89 · CERT IDS00-J"),
        ("python", "Hard-coded API key exposed; should not store secrets in source code.", "OWASP A07 · CWE-798"),
        ("python", "Hard‑coded API key in source code.", "OWASP A07 · CWE-798"),  # a non-breaking hyphen
        ("java", "Hard-coded sensitive information: DB_PASSWORD should not be stored in source code.", "OWASP A07 · CWE-798 · CERT MSC03-J"),
        ("python", "Bare except catches all exceptions; may hide unexpected errors.", "OWASP A10 · CWE-703"),
        ("python", "Silent exception handling in cancel_order swallows errors.", "OWASP A10 · CWE-703"),
        ("java", "Empty catch block swallows exceptions and hides errors.", "OWASP A10 · CWE-703 · CERT ERR00-J"),
        ("java", "Catches the generic Exception class.", "OWASP A10 · CWE-703 · CERT ERR08-J"),
        ("python", "os.system is called with user input.", "OWASP A05 · CWE-78"),
        ("javascript", "Assigning user input to innerHTML allows cross-site scripting.", "OWASP A05 · CWE-79"),
        ("python", "Opening a file from a user-supplied path allows path traversal.", "OWASP A01 · CWE-22"),
        ("python", "pickle.loads on untrusted data.", "OWASP A08 · CWE-502"),
        ("python", "MD5 is a weak hash for passwords.", "OWASP A04 · CWE-327"),
        ("python", "random.random is used to make a session token.", "OWASP A04 · CWE-330"),
        ("java", "java.util.Random generates a password reset token.", "OWASP A04 · CWE-330 · CERT MSC02-J"),
        ("cpp", "Possible null pointer dereference.", "CWE-476"),
        ("cpp", "Memory leak: the buffer allocated with new is never deleted.", "CWE-401 · CERT MEM51-CPP"),
        ("cpp", "Use after free of the node pointer.", "CWE-416 · CERT MEM50-CPP"),
        ("java", "equals() is implemented without hashCode(), which breaks hashing collections.", "CERT MET09-J"),
        ("java", "The stream is never closed.", "CERT FIO04-J"),
    ],
)
def test_a_finding_gets_the_label_for_what_it_describes(language, message, expected):
    assert tag_for(message, language) == expected


@pytest.mark.parametrize(
    "language, message",
    [
        ("python", "Variable 'maxRetries' uses camelCase; must be snake_case."),
        ("python", "Unused import `os`."),
        ("python", "Function is missing a docstring."),
        ("python", "The loop recomputes the length on every pass."),
        ("python", "equals() is implemented without hashCode()."),  # the CERT rule is Java only
        ("python", "The stream is never closed."),
        ("javascript", "Import from '../utils' is unresolved."),  # a relative path is not a traversal
    ],
)
def test_a_finding_that_is_no_weakness_gets_no_label(language, message):
    assert tag_for(message, language) is None


def test_the_table_only_uses_identifiers_from_the_published_lists():
    owasp = {code for code, _ in OWASP_TOP_10}
    cwe = {number for number, _ in CWE_IDS}
    for rule in RULES:
        assert rule.owasp is None or rule.owasp in owasp
        assert rule.cwe is None or rule.cwe in cwe
        for language, cert in rule.cert.items():
            assert cert in {name for name, _ in CERT_RULES[language][1]}, (language, cert)
        assert rule.owasp or rule.cwe or rule.cert, "a rule must give some label"


# ------------------------------------------------------------------ a finding
def test_the_label_is_added_at_the_end_of_the_message():
    tagged = tag_issue(issue("SQL injection via string concatenation."), "python")

    assert tagged.message == "SQL injection via string concatenation. [OWASP A05 · CWE-89]"


def test_a_wrong_label_the_model_wrote_is_replaced():
    tagged = tag_issue(issue("Hard-coded API key in source code. [OWASP A03 · CWE-798]"), "python")

    assert tagged.message == "Hard-coded API key in source code. [OWASP A07 · CWE-798]"


def test_a_label_on_a_finding_that_is_no_weakness_is_removed():
    tagged = tag_issue(issue("Class name uses snake_case. [CWE-863]", category="naming"), "python")

    assert tagged.message == "Class name uses snake_case."


@pytest.mark.parametrize("category", ["naming", "style", "complexity"])
def test_findings_in_categories_no_standard_covers_are_never_labelled(category):
    assert category not in TAGGABLE_CATEGORIES
    assert tag_issue(issue("SQL injection via string concatenation.", category=category), "python").message == (
        "SQL injection via string concatenation."
    )


def test_a_valid_label_the_table_has_no_entry_for_is_kept():
    tagged = tag_issue(issue("Two threads update the counter unsafely. [CWE-367]", category="logic"), "python")

    assert tagged.message == "Two threads update the counter unsafely. [CWE-367]"


@pytest.mark.parametrize("label", ["[CWE-9999]", "[OWASP A11]", "[CERT IDS00-J]", "[CWE-9999 · OWASP A11]"])
def test_a_label_with_invented_identifiers_is_dropped(label):
    tagged = tag_issue(issue(f"Something odd happens here. {label}", category="logic"), "python")

    assert tagged.message == "Something odd happens here."  # CERT IDS00-J is Java only, so a Python label drops it


def test_only_the_real_parts_of_a_mixed_label_are_kept():
    tagged = tag_issue(issue("Something odd happens here. [OWASP A99 · CWE-367]", category="logic"), "python")

    assert tagged.message == "Something odd happens here. [CWE-367]"


def test_a_documents_rule_reference_is_kept_alongside_the_label():
    tagged = tag_issue(issue("Per team_standards.md: SQL built by concatenation with user input [3.1]"), "python")

    assert tagged.message == "Per team_standards.md: SQL built by concatenation with user input [3.1] [OWASP A05 · CWE-89]"


def test_labelling_twice_changes_nothing():
    once = tag_issue(issue("SQL injection via string concatenation. [CWE-89]"), "python")

    assert tag_issue(once, "python") == once


def test_an_unlabelled_finding_is_returned_as_it_was():
    original = issue("Function is missing a docstring.", category="best_practice")

    assert tag_issue(original, "python") is original
    assert tag_issues([original], "python") == [original]


# ------------------------------------------------------------------ in a review
class _Model:
    def __init__(self, issues):
        self.issues = issues
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        if kwargs["response_model"] is ProjectPassResult:
            return ProjectPassResult(summary="s", issues=[])
        return ReviewResult(issues=list(self.issues), summary="ok")


SOURCE = "import sqlite3\nKEY = 'sk-live'\n\ndef find(c, name):\n    c.execute('SELECT * FROM t WHERE n = ' + name)\n\ndef cancel():\n    try:\n        pass\n    except:\n        pass\n"


def test_a_review_labels_findings_whatever_the_model_wrote(monkeypatch):
    model = _Model(
        [
            issue("Hard-coded API key exposed. [OWASP A03 · CWE-798]", line=2),
            issue("SQL injection via string concatenation.", line=5),
            issue("Bare except swallows errors.", category="best_practice", line=10),
            issue("Name `find` is vague. [CWE-863]", category="naming", line=4),
        ]
    )
    monkeypatch.setattr("app.pipeline.get_client", lambda: model)

    by_line = {found.line: found.message for found in review_code(SOURCE, "python").issues}

    assert by_line[2] == "Hard-coded API key exposed. [OWASP A07 · CWE-798]"
    assert by_line[5] == "SQL injection via string concatenation. [OWASP A05 · CWE-89]"
    assert by_line[10] == "Bare except swallows errors. [OWASP A10 · CWE-703]"
    assert by_line[4] == "Name `find` is vague."


def test_a_java_review_adds_the_cert_rule(monkeypatch):
    source = "class A {\n  void f() {\n    run(\"SELECT \" + x);\n  }\n}\n"
    monkeypatch.setattr("app.pipeline.get_client", lambda: _Model([issue("SQL injection via string concatenation.", line=3)]))

    messages = [found.message for found in review_code(source, "java").issues]

    assert messages == ["SQL injection via string concatenation. [OWASP A05 · CWE-89 · CERT IDS00-J]"]
