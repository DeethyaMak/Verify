import pytest
from pydantic import ValidationError

from app.analysis.relations import RelatedRef
from app.llm.schemas import (
    FileReview,
    Issue,
    IssueLocation,
    ProjectFindings,
    ProjectIssue,
    ProjectIssueDraft,
    ProjectReviewResult,
    ReviewResult,
    ProjectStats,
)


def test_a_single_file_issue_needs_no_cross_file_fields():
    issue = Issue(line=1, category="naming", severity="info", message="m")

    assert issue.related_locations == [] and issue.suggestion is None


def test_an_issue_can_point_at_other_files():
    issue = Issue(
        line=3, category="logic", severity="warning", message="m",
        related_locations=[IssueLocation(file="b.py", line=7), IssueLocation(file="c.py")],
    )

    assert [(loc.file, loc.line) for loc in issue.related_locations] == [("b.py", 7), ("c.py", None)]


def test_a_file_review_defaults_to_no_related_files():
    assert FileReview(path="a.py", status="ok").related == []


def test_project_issues_must_say_where_they_came_from_but_model_drafts_do_not():
    draft = ProjectIssueDraft(severity="info", category="architecture", message="m", files=["a.py", "b.py"])

    assert ProjectIssue(**draft.model_dump(), origin="llm").origin == "llm"
    with pytest.raises(ValidationError):
        ProjectIssue(**draft.model_dump())


def test_unknown_project_categories_become_other():
    assert ProjectIssueDraft(severity="info", category="vibes", message="m", files=[]).category.value == "other"


def test_the_project_result_round_trips_through_json():
    result = ProjectReviewResult(
        files=[FileReview(path="a.py", status="ok", related=[RelatedRef(path="b.py", direction="imports", names=["f"])])],
        project=ProjectFindings(
            summary="s",
            stats=ProjectStats(total_files=1, failed_files=0, total_issues=0),
            issues=[ProjectIssue(severity="info", category="duplication", message="m", files=["a.py", "b.py"], origin="static")],
        ),
    )

    assert ProjectReviewResult.model_validate_json(result.model_dump_json()) == result


# ---------------------------------------------------------------- categories a model invents


@pytest.mark.parametrize(
    ("given", "expected"),
    [
        ("documentation", "best_practice"),
        ("type_hints", "best_practice"),
        ("Type Hints", "best_practice"),
        ("error-handling", "best_practice"),
        ("formatting", "style"),
        ("naming_convention", "naming"),
        ("Structure", "complexity"),
        ("SECURITY", "security"),
        ("best_practice", "best_practice"),
        ("", "other"),
        ("vibes", "other"),
    ],
)
def test_an_invented_category_becomes_the_nearest_known_one(given, expected):
    issue = Issue(line=1, category=given, severity="info", message="m", suggestion=None)

    assert issue.category.value == expected


def test_one_invented_category_does_not_fail_the_whole_review():
    result = ReviewResult.model_validate(
        {
            "summary": "s",
            "issues": [
                {"line": 1, "category": "documentation", "severity": "warning", "message": "Per Standards: needs a docstring"},
                {"line": 2, "category": "security", "severity": "error", "message": "Hardcoded key"},
                {"line": 3, "category": "type_hints", "severity": "info", "message": "Add hints"},
            ],
        }
    )

    assert [i.category.value for i in result.issues] == ["best_practice", "security", "best_practice"]


def test_a_category_that_is_not_text_is_still_rejected():
    with pytest.raises(ValidationError):
        Issue(line=1, category=5, severity="info", message="m")
