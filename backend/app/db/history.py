"""Reads and deletes a user's saved analyses. Every query is limited to `user_id`; another user's
analysis looks exactly like one that does not exist."""

from __future__ import annotations

import logging
from typing import Any

from app.analysis.relations import ProjectGraph, RelatedRef
from app.db import store
from app.db.errors import NotFound, NotReady, ReportIncomplete
from app.db.models import AnalysisSummary, SavedAnalysis
from app.llm.schemas import (
    FileReview,
    Issue,
    IssueLocation,
    ProjectFindings,
    ProjectIssue,
    ProjectReviewResult,
    ProjectStats,
    ReferenceUsed,
    VerificationStatus,
)
from app.pipeline import compute_stats

logger = logging.getLogger(__name__)

_SUMMARY_COLUMNS = (
    "id, created_at, source_kind, file_count, stats, project_id, project_name, primary_goal, framework, "
    "project:projects(name)"
)


def summary_from_row(row: dict[str, Any]) -> AnalysisSummary:
    stats = row.get("stats") or {}
    project = row.get("project") or {}
    return AnalysisSummary(
        id=row["id"],
        created_at=row["created_at"],
        source_kind=row["source_kind"],
        file_count=row["file_count"],
        project_id=row.get("project_id"),
        # The project's current name wins; the name typed at the time covers unsaved-project analyses.
        project_name=project.get("name") or row.get("project_name"),
        primary_goal=row.get("primary_goal"),
        framework=row.get("framework"),
        total_issues=stats.get("total_issues", 0),
        failed_files=stats.get("failed_files", 0),
        issues_by_severity=stats.get("issues_by_severity") or {},
    )


def list_analyses(
    user_id: str, *, project_id: str | None = None, limit: int = 50, offset: int = 0
) -> tuple[list[AnalysisSummary], int]:
    """Newest first. `project_id` filters to one project; the word "none" means analyses with no project."""
    query = store.client().table("analyses").select(_SUMMARY_COLUMNS, count="exact").eq("user_id", user_id)
    if project_id == "none":
        query = query.is_("project_id", "null")
    elif project_id:
        query = query.eq("project_id", store.valid_id(project_id))
    response = query.order("created_at", desc=True).range(offset, offset + limit - 1).execute()
    return [summary_from_row(row) for row in response.data], response.count or 0


def get_analysis(user_id: str, analysis_id: str) -> SavedAnalysis:
    return _assemble(*_stored_rows(user_id, analysis_id))


def load_complete_analysis(user_id: str, analysis_id: str) -> tuple[SavedAnalysis, str | None]:
    """The analysis and the model that produced it, only when every stored part of it is there and readable.
    Opening an analysis tolerates a missing or unreadable row; a report must not leave one out unnoticed."""
    analysis, file_rows, issue_rows, project_issue_rows = _stored_rows(user_id, analysis_id)

    stored = len(issue_rows) + len(project_issue_rows)
    expected = (analysis.get("stats") or {}).get("total_issues")
    # The analysis row is written before its files and findings, so too few of either means it is not all saved.
    if len(file_rows) < analysis["file_count"] or (expected is not None and stored < expected):
        raise NotReady("This analysis isn't fully saved yet. Try again in a moment.")

    saved = _assemble(analysis, file_rows, issue_rows, project_issue_rows)
    result = saved.result
    readable = sum(len(file.issues) for file in result.files) + len(result.project.issues if result.project else [])
    if readable < stored or (analysis.get("reference_docs") and result.reference is None):
        raise ReportIncomplete("Some of this analysis couldn't be read, so no report was made.")
    return saved, analysis.get("model")


def _assemble(
    analysis: dict[str, Any],
    file_rows: list[dict[str, Any]],
    issue_rows: list[dict[str, Any]],
    project_issue_rows: list[dict[str, Any]],
) -> SavedAnalysis:
    result = build_result(analysis, file_rows, issue_rows, project_issue_rows)
    return SavedAnalysis(**summary_from_row(analysis).model_dump(), result=result)


def _stored_rows(user_id: str, analysis_id: str) -> tuple[dict, list[dict], list[dict], list[dict]]:
    """The caller's analysis row with its file, finding and project-finding rows."""
    db = store.client()
    analysis_id = store.valid_id(analysis_id)
    found = (
        db.table("analyses")
        .select("*, project:projects(name)")
        .eq("id", analysis_id)
        .eq("user_id", user_id)
        .limit(1)
        .execute()
        .data
    )
    if not found:
        raise NotFound("Analysis not found.")
    analysis = found[0]

    file_rows = db.table("file_reviews").select("*").eq("analysis_id", analysis_id).order("path").execute().data
    issue_rows = []
    if file_rows:
        issue_rows = (
            db.table("issues")
            .select("*")
            .in_("file_review_id", [row["id"] for row in file_rows])
            .order("line")
            .execute()
            .data
        )
    project_issue_rows = db.table("project_issues").select("*").eq("analysis_id", analysis_id).execute().data
    return analysis, file_rows, issue_rows, project_issue_rows


def _stored_status(row: dict[str, Any]) -> VerificationStatus:
    """A finding saved before it had a status (or with one that is not on the list) is unverified: an old record is
    never presented as checked."""
    value = row.get("verification_status")
    if value is None:
        return VerificationStatus.unverified
    try:
        return VerificationStatus(value)
    except ValueError:
        logger.warning("Treated a stored finding with an unknown verification status as unverified: %s", row.get("id"))
        return VerificationStatus.unverified


def delete_analysis(user_id: str, analysis_id: str) -> None:
    db = store.client()
    analysis_id = store.valid_id(analysis_id)
    deleted = db.table("analyses").delete().eq("id", analysis_id).eq("user_id", user_id).execute().data
    if not deleted:
        raise NotFound("Analysis not found.")  # children go with it (cascade)


def build_result(
    analysis: dict[str, Any],
    file_rows: list[dict[str, Any]],
    issue_rows: list[dict[str, Any]],
    project_issue_rows: list[dict[str, Any]],
) -> ProjectReviewResult:
    """The stored rows put back into the shape the review endpoints return. Pure, so it is easy to test.
    A row that no longer validates is skipped (and logged) rather than hiding the rest of the analysis."""
    issues_by_file: dict[str, list[Issue]] = {}
    for row in issue_rows:
        try:
            issue = Issue(
                line=row["line"],
                category=row["category"],
                severity=row["severity"],
                message=row["message"],
                suggestion=row.get("suggestion"),
                related_locations=[IssueLocation(**loc) for loc in (row.get("related_locations") or [])],
                verification_status=_stored_status(row),
            )
        except Exception:
            logger.warning("Skipped a stored issue that no longer validates: %s", row.get("id"))
            continue
        issues_by_file.setdefault(row["file_review_id"], []).append(issue)

    def related_refs(row: dict[str, Any]) -> list[RelatedRef]:
        refs = []
        for ref in row.get("related") or []:
            try:
                refs.append(RelatedRef(**ref))
            except Exception:
                logger.warning("Skipped a stored related file that no longer validates: %s", row.get("id"))
        return refs

    files = [
        FileReview(
            path=row["path"],
            language=row.get("language"),
            status=row["status"],
            error=row.get("error"),
            summary=row.get("summary"),
            issues=issues_by_file.get(row["id"], []),
            related=related_refs(row),
        )
        for row in file_rows
    ]

    project_issues = []
    for row in project_issue_rows:
        try:
            project_issues.append(
                ProjectIssue(
                    severity=row["severity"],
                    category=row["category"],
                    message=row["message"],
                    suggestion=row.get("suggestion"),
                    files=row.get("files") or [],
                    origin=row["origin"],
                    verification_status=_stored_status(row),
                )
            )
        except Exception:
            logger.warning("Skipped a stored project issue that no longer validates: %s", row.get("id"))

    graph = None
    if analysis.get("graph"):
        try:
            graph = ProjectGraph.model_validate(analysis["graph"])
        except Exception:
            logger.warning("The stored graph of analysis %s no longer validates", analysis.get("id"))

    project = None
    if graph is not None or analysis.get("project_summary") or project_issues:
        stats = ProjectStats.model_validate(analysis["stats"]) if analysis.get("stats") else compute_stats(files, project_issues)
        project = ProjectFindings(summary=analysis.get("project_summary"), stats=stats, issues=project_issues)

    reference = None
    if analysis.get("reference_docs"):
        try:
            reference = ReferenceUsed.model_validate(analysis["reference_docs"])
        except Exception:
            logger.warning("The stored documents of analysis %s no longer validate", analysis.get("id"))

    return ProjectReviewResult(files=files, graph=graph, project=project, analysis_id=analysis.get("id"), reference=reference)
