import pytest

from app.llm.cleanup import clean_issues, clean_project_issues, is_duplicate_issue, similarity
from app.llm.schemas import Issue, ProjectIssue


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


def issue(line, message, severity="info", category="logic"):
    return Issue(line=line, category=category, severity=severity, message=message, suggestion=None)


def project_issue(message, files=("a.py", "b.py"), category="consistency", severity="info"):
    return ProjectIssue(severity=severity, category=category, message=message, files=list(files), origin="llm")


def test_digits_inside_identifiers_keep_messages_apart():
    assert similarity("md5 is weak", "sha1 is weak") < 1.0
    assert similarity("thing1 fails", "thing2 fails") < 1.0


def test_similarity_is_the_share_of_distinct_words_in_common():
    assert similarity("Return None when empty", "return none when empty") == 1.0
    assert similarity("alpha beta gamma", "delta epsilon zeta") == 0.0
    assert similarity("", "") == 0.0
    assert 0.3 < similarity("calls safe_div with one argument", "safe_div called with a single argument") < 0.9


def test_findings_past_the_end_of_the_file_are_dropped_and_line_zero_becomes_line_one():
    cleaned = clean_issues([issue(8, "a"), issue(12, "beyond the end"), issue(0, "file level")], line_count=10, max_issues=9)

    assert sorted(i.line for i in cleaned) == [1, 8]


def test_an_unknown_file_length_skips_the_range_check():
    assert [i.line for i in clean_issues([issue(500, "far down")], line_count=0, max_issues=5)] == [500]


def test_the_same_problem_in_different_words_is_reported_once_keeping_the_most_severe():
    noisy = [
        issue(11, "summary calls safe_div with only one argument but it requires two arguments", "warning"),
        issue(11, "The summary function calls safe_div with one argument (done) but safe_div requires two arguments.", "error"),
        issue(6, "percent multiplies the result of safe_div, which can return None, causing a TypeError", "error"),
    ]

    cleaned = clean_issues(noisy, line_count=20, max_issues=9)

    assert [(i.line, i.severity.value) for i in cleaned] == [(6, "error"), (11, "error")]


def test_different_problems_in_one_category_are_both_kept():
    cleaned = clean_issues(
        [issue(3, "Unhandled None return from fetch_user", "warning"), issue(9, "Retry loop never sleeps between attempts", "warning")],
        line_count=20, max_issues=9,
    )

    assert len(cleaned) == 2


def test_the_same_wording_on_one_line_is_a_duplicate_even_across_categories():
    a, b = issue(4, "Parameter name x is not descriptive", category="naming"), issue(4, "Parameter x is not a descriptive name", category="style")

    assert is_duplicate_issue(a, b)
    assert len(clean_issues([a, b], line_count=10, max_issues=9)) == 1


def test_results_are_ordered_by_severity_then_line_and_capped():
    many = [issue(n, DISTINCT[i], severity) for i, (n, severity) in
            enumerate([(9, "info"), (3, "warning"), (7, "error"), (1, "info"), (5, "error"), (2, "warning")])]

    cleaned = clean_issues(many, line_count=50, max_issues=4)

    assert [(i.severity.value, i.line) for i in cleaned] == [("error", 5), ("error", 7), ("warning", 2), ("warning", 3)]


def test_the_original_list_and_its_issues_are_left_untouched():
    original = [issue(0, "file level note about the module")]

    clean_issues(original, line_count=5, max_issues=5)

    assert original[0].line == 0


def test_project_findings_about_the_same_files_worded_alike_collapse_keeping_the_most_severe():
    cleaned = clean_project_issues(
        [
            project_issue("Error handling differs between the modules.", severity="info"),
            project_issue("Error handling is inconsistent between the modules.", severity="warning"),
            project_issue("Logging is configured differently.", files=("a.py", "c.py")),
        ],
        max_issues=5,
    )

    assert [(i.severity.value, i.files) for i in cleaned] == [("warning", ["a.py", "b.py"]), ("info", ["a.py", "c.py"])]


def test_two_different_problems_about_the_same_files_are_both_kept():
    cleaned = clean_project_issues(
        [
            project_issue("percent never handles the None that safe_div returns", files=("report.py", "calc.py"), category="logic"),
            project_issue("summary calls safe_div with one argument instead of two", files=("report.py", "calc.py"), category="logic"),
        ],
        max_issues=5,
    )

    assert len(cleaned) == 2


def test_near_identical_project_findings_on_different_files_are_still_collapsed_and_the_rest_capped():
    twins = [project_issue("Duplicated percent formatting logic between helpers and report", files=("a.py", "b.py")),
             project_issue("Duplicated percent formatting logic between helpers and report.", files=("a.py", "c.py"))]
    distinct = [project_issue(DISTINCT[n], files=(f"f{n}.py", f"g{n}.py"), category="architecture") for n in range(6)]

    assert len(clean_project_issues(twins, max_issues=5)) == 1
    assert len(clean_project_issues(distinct, max_issues=3)) == 3


@pytest.mark.parametrize("function, args", [(clean_issues, ([], 10, 5)), (clean_project_issues, ([], 5))])
def test_nothing_in_nothing_out(function, args):
    assert function(*args) == []


def test_only_the_most_important_info_findings_survive_the_info_cap():
    findings = [issue(n + 1, DISTINCT[n], "info") for n in range(4)] + [issue(7, DISTINCT[4], "warning"), issue(8, DISTINCT[5], "error")]

    cleaned = clean_issues(findings, line_count=50, max_issues=9, max_info=2)

    assert [(i.severity.value, i.line) for i in cleaned] == [("error", 8), ("warning", 7), ("info", 1), ("info", 2)]


def test_the_info_cap_never_removes_warnings_or_errors():
    findings = [issue(n + 1, DISTINCT[n], "warning") for n in range(4)]

    assert len(clean_issues(findings, line_count=50, max_issues=9, max_info=0)) == 4


def test_no_info_cap_means_no_limit_and_zero_means_none():
    findings = [issue(n + 1, DISTINCT[n], "info") for n in range(4)]

    assert len(clean_issues(findings, line_count=50, max_issues=9)) == 4
    assert clean_issues(findings, line_count=50, max_issues=9, max_info=0) == []
