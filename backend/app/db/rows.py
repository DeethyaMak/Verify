"""Turns review results into database rows. Pure functions: no network, no client."""

from __future__ import annotations

import hashlib
import uuid
from typing import Any

from app.llm.schemas import FileReview, Issue, ProjectIssue

SNIPPET_PATH = "Pasted snippet"  # the path a pasted snippet is stored under; matches the frontend's label


def source_hash(source: str) -> str:
    return hashlib.sha256(source.encode("utf-8")).hexdigest()


def analysis_row(
    analysis_id: str,
    *,
    source_kind: str,
    file_count: int,
    model: str,
    project_summary: str | None,
    stats: dict[str, Any],
    graph: dict[str, Any] | None,
    user_id: str | None = None,
    project_id: str | None = None,
    version_id: str | None = None,
    context_columns: dict[str, str] | None = None,
    reference: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """`context_columns` holds only the project-context fields that were provided, so an analysis saved
    without any context sends no extra columns (and works on a database that has not been migrated).
    `reference` (which of the user's documents it was judged against) is sent only when there was one, for the same reason."""
    return {
        **(context_columns or {}),
        **({"reference_docs": reference} if reference else {}),
        **({"project_id": project_id} if project_id else {}),
        **({"version_id": version_id} if version_id else {}),
        "id": analysis_id,
        "user_id": user_id,
        "source_kind": source_kind,
        "file_count": file_count,
        "model": model,
        "project_summary": project_summary,
        "stats": stats,
        "graph": graph if graph is not None else {},  # the column is NOT NULL; {} means "no graph"
    }


def file_review_row(
    analysis_id: str,
    file_review_id: str,
    review: FileReview,
    *,
    path: str,
    source: str | None,
    store_source_text: bool,
) -> dict[str, Any]:
    """`source` is None for a file rejected before it could be read; it then has no hash or line count."""
    return {
        "id": file_review_id,
        "analysis_id": analysis_id,
        "path": path,
        "language": review.language,
        "status": review.status,
        "error": review.error,
        "summary": review.summary,
        "source_hash": source_hash(source) if source is not None else None,
        "line_count": len(source.splitlines()) if source is not None else None,
        "related": [ref.model_dump(mode="json") for ref in review.related],
        "source_text": source if (store_source_text and source is not None) else None,
    }


def issue_rows(file_review_id: str, issues: list[Issue]) -> list[dict[str, Any]]:
    return [
        {
            "id": str(uuid.uuid4()),
            "file_review_id": file_review_id,
            "line": issue.line,
            "category": issue.category.value,
            "severity": issue.severity.value,
            "message": issue.message,
            "suggestion": issue.suggestion,
            "related_locations": [location.model_dump(mode="json") for location in issue.related_locations],
            "verification_status": issue.verification_status.value,
        }
        for issue in issues
    ]


def project_issue_rows(analysis_id: str, issues: list[ProjectIssue]) -> list[dict[str, Any]]:
    return [
        {
            "id": str(uuid.uuid4()),
            "analysis_id": analysis_id,
            "severity": issue.severity.value,
            "category": issue.category.value,
            "message": issue.message,
            "suggestion": issue.suggestion,
            "files": list(issue.files),
            "origin": issue.origin,
            "verification_status": issue.verification_status.value,
        }
        for issue in issues
    ]


def unique_paths(paths: list[str]) -> list[str]:
    """A repeated path would break the (analysis_id, path) uniqueness, so later copies get a suffix."""
    seen: dict[str, int] = {}
    result = []
    for path in paths:
        count = seen.get(path, 0)
        seen[path] = count + 1
        result.append(path if count == 0 else f"{path} (duplicate {count})")
    return result
