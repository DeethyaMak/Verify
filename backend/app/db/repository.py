"""Saves finished analyses to Supabase. Saving is best effort: it never raises and never fails a review."""

from __future__ import annotations

import logging
import uuid

from postgrest.exceptions import APIError

from app.config import MODEL_NAME, SAVE_ANALYSES, STORE_SOURCE_TEXT
from app.db import rows
from app.db.client import get_supabase
from app.llm.project_context import ProjectContext
from app.llm.schemas import FileReview, ProjectReviewResult, ReviewResult
from app.pipeline import ProjectFile, compute_stats

logger = logging.getLogger(__name__)


def save_project_analysis(
    files: list[ProjectFile],
    result: ProjectReviewResult,
    context: ProjectContext | None = None,
    user_id: str | None = None,
    project_id: str | None = None,
    version_id: str | None = None,
    analysis_id: str | None = None,
) -> str | None:
    """Save a project review for `user_id`. Returns the analysis id, or None when saving is off, the
    caller is anonymous, or saving failed. `analysis_id` saves it under an id chosen earlier."""
    if not SAVE_ANALYSES or not user_id:
        return None

    # Reviews come back in upload order, so each pairs with the file it came from.
    sources = [None if file.error else file.source for file in files] if len(files) == len(result.files) else []
    sources += [None] * (len(result.files) - len(sources))

    analysis_id = analysis_id or str(uuid.uuid4())
    stats = result.project.stats if result.project else compute_stats(result.files, [])
    analysis = rows.analysis_row(
        analysis_id,
        source_kind="files",
        file_count=len(result.files),
        model=MODEL_NAME,
        project_summary=result.project.summary if result.project else None,
        stats=stats.model_dump(mode="json"),
        graph=result.graph.model_dump(mode="json") if result.graph else None,
        user_id=user_id,
        project_id=project_id,
        version_id=version_id,
        context_columns=context.db_columns() if context else None,
        reference=result.reference.model_dump(mode="json") if result.reference else None,
    )
    project_issues = rows.project_issue_rows(analysis_id, result.project.issues if result.project else [])
    return _save(analysis_id, analysis, list(zip(result.files, sources)), project_issues)


def save_single_review(
    *,
    path: str,
    language: str,
    source: str,
    result: ReviewResult,
    source_kind: str,
    context: ProjectContext | None = None,
    user_id: str | None = None,
    analysis_id: str | None = None,
) -> str | None:
    """Save a one-file review (a pasted snippet or a single uploaded file) for `user_id`."""
    if not SAVE_ANALYSES or not user_id:
        return None

    review = FileReview(
        path=path, language=language, status="ok", summary=result.summary, issues=result.issues
    )
    analysis_id = analysis_id or str(uuid.uuid4())
    analysis = rows.analysis_row(
        analysis_id,
        source_kind=source_kind,
        file_count=1,
        model=MODEL_NAME,
        project_summary=None,
        stats=compute_stats([review], []).model_dump(mode="json"),
        graph=None,
        user_id=user_id,
        context_columns=context.db_columns() if context else None,
        reference=context.reference.used().model_dump(mode="json") if context and context.reference else None,
    )
    return _save(analysis_id, analysis, [(review, source)], [])


def _save(
    analysis_id: str,
    analysis: dict,
    reviews: list[tuple[FileReview, str | None]],
    project_issue_rows: list[dict],
) -> str | None:
    analysis_inserted = False
    try:
        client = get_supabase()
        if client is None:
            logger.info("Supabase is not configured; the analysis was not saved")
            return None

        paths = rows.unique_paths([review.path for review, _ in reviews])
        file_rows, issue_rows = [], []
        for path, (review, source) in zip(paths, reviews):
            file_review_id = str(uuid.uuid4())
            file_rows.append(
                rows.file_review_row(
                    analysis_id, file_review_id, review, path=path, source=source, store_source_text=STORE_SOURCE_TEXT
                )
            )
            issue_rows += rows.issue_rows(file_review_id, review.issues)

        # Parents first: each table's rows point at the one inserted before it.
        client.table("analyses").insert(analysis).execute()
        analysis_inserted = True
        for table, batch in (("file_reviews", file_rows), ("issues", issue_rows), ("project_issues", project_issue_rows)):
            if batch:
                _insert(client, table, batch)
        return analysis_id
    except Exception:
        logger.exception("Saving the analysis failed")
        if analysis_inserted:
            _discard(analysis_id)  # no half-saved analysis left behind
        return None


def _insert(client, table: str, batch: list[dict]) -> None:
    """Inserts `batch`. On a database that backend/sql/finding_verification.sql has not been run on, the findings
    are saved without their status (they read back as unverified) instead of losing the whole analysis."""
    try:
        client.table(table).insert(batch).execute()
    except APIError as exc:
        # PostgREST's and Postgres's codes for a column that does not exist.
        if exc.code not in ("PGRST204", "42703") or "verification_status" not in (exc.message or ""):
            raise
        logger.warning("%s has no verification_status column; run backend/sql/finding_verification.sql", table)
        client.table(table).insert(
            [{key: value for key, value in row.items() if key != "verification_status"} for row in batch]
        ).execute()


def _discard(analysis_id: str) -> None:
    try:
        get_supabase().table("analyses").delete().eq("id", analysis_id).execute()  # children cascade
    except Exception:
        logger.exception("Could not remove the partly saved analysis %s", analysis_id)
