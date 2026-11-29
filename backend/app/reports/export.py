"""Exporting a user's saved analysis. The result is either a whole report or an error, never part of one."""

from __future__ import annotations

import logging

from app.db import history, store
from app.db.errors import ExportFailed, StoreError
from app.reports.markdown import render_markdown

logger = logging.getLogger(__name__)


def report_filename(analysis_id: str) -> str:
    """Built from the validated id alone, so it is the same every time and holds no text a user typed."""
    return f"verify-report-{store.valid_id(analysis_id)}.md"


def markdown_report(user_id: str, analysis_id: str) -> tuple[str, bytes]:
    """(filename, content) for the caller's analysis. Someone else's analysis is a not-found."""
    try:
        saved, model = history.load_complete_analysis(user_id, analysis_id)
        return report_filename(saved.id), render_markdown(saved, model).encode("utf-8", errors="replace")
    except StoreError:
        raise
    except Exception:
        logger.exception("Exporting analysis %r failed", analysis_id)
        raise ExportFailed("The report couldn't be created. Please try again.") from None
