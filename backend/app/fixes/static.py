"""Fixes that need no model: the exact edit a language's static check already knows."""

from __future__ import annotations

import logging

from app.analysis.registry import checks_for
from app.analysis.static_checks import StaticFix, StaticIssue

logger = logging.getLogger(__name__)


def static_finding(language: str | None, source: str, line: int, category: str, message: str) -> StaticIssue | None:
    """The finding the static checks make at this place, found by running them again on the same text. The
    finding is identified by where it is and what it says, exactly as it was reported."""
    checks = checks_for(language) if language else None
    if checks is None:
        return None
    try:
        found = checks(source)
    except Exception:
        logger.exception("Static checks failed while looking for a fix")
        return None

    candidates = [issue for issue in found if issue.line == line and issue.category == category]
    exact = [issue for issue in candidates if issue.message == message]
    chosen = exact or (candidates if len(candidates) == 1 else [])
    return chosen[0] if chosen else None


def static_fix(language: str | None, source: str, line: int, category: str, message: str) -> StaticFix | None:
    """The mechanical fix for that finding, if it has one."""
    finding = static_finding(language, source, line, category, message)
    return finding.fix if finding else None
