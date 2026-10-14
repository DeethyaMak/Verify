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


def test_unknown_project_categories_are_rejected():
    with pytest.raises(ValidationError):
        ProjectIssueDraft(severity="info", category="vibes", message="m", files=[])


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
