"""A fix written by the model, checked like any other edit before it is offered. The model's answer is never
trusted: its text must be found in the file exactly once, stay small, and leave the file parsing."""

from __future__ import annotations

import logging
from dataclasses import dataclass

from app.fixes.engine import Edit, EditRejected, apply_edit
from app.llm.client import refusal_reason
from app.llm.fixes import ask_for_fix

logger = logging.getLogger(__name__)

_MAX_ORIGINAL_LINES = 30
_MAX_REPLACEMENT_LINES = 60
_UNAVAILABLE = "The model could not write a fix right now. Try again in a moment."
_DECLINED = "The model could not find a safe change for this issue that can be made from this file alone."


@dataclass(frozen=True)
class ModelFix:
    edit: Edit | None  # None when there is no fix
    explanation: str = ""
    reason: str = ""  # why there is none


def _one_line(text: str, limit: int = 200) -> str:
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def model_fix(
    *,
    language: str | None,
    path: str,
    source: str,
    line: int,
    category: str,
    severity: str,
    message: str,
    suggestion: str | None,
) -> ModelFix:
    """Ask the model to fix one issue and check what comes back."""
    try:
        proposal = ask_for_fix(
            language=language or "text", path=path, source=source, line=line, category=category,
            severity=severity, message=message, suggestion=suggestion,
        )
    except Exception as exc:
        logger.exception("The model failed while writing a fix")
        return ModelFix(None, reason=refusal_reason(exc) or _UNAVAILABLE)

    if not proposal.can_fix or not proposal.original:
        return ModelFix(None, reason=_one_line(proposal.reason) or _DECLINED)
    if proposal.original.count("\n") + 1 > _MAX_ORIGINAL_LINES or proposal.replacement.count("\n") + 1 > _MAX_REPLACEMENT_LINES:
        return ModelFix(None, reason="The model's change is too large to apply automatically.")

    edit = Edit(proposal.original, proposal.replacement, line)
    try:
        apply_edit(language, source, edit)  # only to check it; the caller applies it to the current file
    except EditRejected as exc:
        return ModelFix(None, reason=f"The model's suggestion could not be applied safely. {exc}")
    return ModelFix(edit, explanation=_one_line(proposal.explanation))
