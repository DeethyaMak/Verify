"""Finding and applying fixes to a project's files. Applying fixes saves one new "fix" version, so they can be
undone by restoring the version before it. Every query is limited to `user_id`."""

from __future__ import annotations

import re
import time
from collections import OrderedDict
from typing import Any

from app.analysis.static_checks import StaticFix
from app.config import MAX_PROJECT_BYTES
from app.db import diffing, history, store, versions
from app.db.errors import Conflict, FixRejected, NotFound, TooLarge
from app.db.models import (
    FixAll,
    FixAllRequest,
    FixApplyRequest,
    FixEdit,
    FixFilePreview,
    FixPreview,
    FixPreviewRequest,
    FixSuggestion,
    FixSuggestRequest,
    VersionNode,
)
from app.fixes.engine import Edit, EditRejected, apply_edit
from app.fixes.model_fix import model_fix
from app.db.rows import source_hash
from app.fixes.static import static_finding, static_fix

_STALE = "The project changed since this fix was previewed. Preview it again to see the current code."
_NEEDS_INPUT = (
    "Fixing this takes a decision only you can make, such as which rows to change or which columns to list, "
    "so there is no automatic fix."
)
_MAX_ALL = 25  # the most fixes applied in one go, matching the request limit

# Writing a fix costs a model call, and the free model allows few per day. The text the analysis ran on never
# changes, so asking again for the same finding gets the same answer without another call.
_REMEMBER_FOR_SECONDS = 3600
_REMEMBER_UP_TO = 200
_recent: OrderedDict[tuple, tuple[float, FixSuggestion]] = OrderedDict()


def forget_recent_suggestions() -> None:
    _recent.clear()


def _recall(key: tuple) -> FixSuggestion | None:
    found = _recent.get(key)
    if found is None:
        return None
    if time.monotonic() - found[0] > _REMEMBER_FOR_SECONDS:
        del _recent[key]
        return None
    _recent.move_to_end(key)
    return found[1]


def _remember(key: tuple, suggestion: FixSuggestion) -> None:
    _recent[key] = (time.monotonic(), suggestion)
    _recent.move_to_end(key)
    while len(_recent) > _REMEMBER_UP_TO:
        _recent.popitem(last=False)


def _working_copy(project_id: str) -> dict[str, str]:
    rows = store.client().table("project_files").select("path, content").eq("project_id", project_id).execute().data
    return {row["path"]: row["content"] for row in rows}


# ---------------------------------------------------------------- finding fixes


def _analysis_of(user_id: str, project: dict[str, Any], analysis_id: str) -> dict[str, Any]:
    found = (
        store.client()
        .table("analyses")
        .select("id, project_id, version_id")
        .eq("id", store.valid_id(analysis_id))
        .eq("user_id", user_id)
        .limit(1)
        .execute()
        .data
    )
    if not found or found[0].get("project_id") != project["id"]:
        raise NotFound("Analysis not found.")
    return found[0]


def _source_of(
    user_id: str,
    project: dict[str, Any],
    analysis: dict[str, Any] | None,
    path: str,
    current: dict[str, str] | None = None,
) -> tuple[str | None, str]:
    """The file's text, or None and why not. With an analysis that has a version, it is the file as that
    analysis saw it. Otherwise (no analysis, or one from before versions were kept) it is the project's file
    as it is now; `current` can hold that, to save fetching it again."""
    if analysis is not None and analysis.get("version_id"):
        try:
            return versions.get_version_file(user_id, project["id"], analysis["version_id"], path).content, ""
        except NotFound:
            return None, "That file is not part of the version this analysis ran on."
    files = current if current is not None else _working_copy(project["id"])
    if path not in files:
        return None, "That file is no longer in the project."
    return files[path], ""


def _edit_of(path: str, line: int, fix: StaticFix) -> FixEdit:
    return FixEdit(path=path, original=fix.original, replacement=fix.replacement, line=line)


def suggest(user_id: str, project_id: str, request: FixSuggestRequest) -> FixSuggestion:
    """The fix for one finding of a saved analysis of this project. A mechanical fix is used when the checks
    know one; otherwise the model is asked, and its answer is checked before it is offered. Both are worked
    out from the text the analysis ran on, so the edit's code matches what the finding was about."""
    project = store.owned_project(user_id, project_id, "id, head_version_id")
    analysis = _analysis_of(user_id, project, request.analysis_id) if request.analysis_id else None
    source, why_not = _source_of(user_id, project, analysis, request.path)
    if source is None:
        return FixSuggestion(available=False, reason=why_not)

    language = versions.language_of(request.path)
    finding = static_finding(language, source, request.line, request.category, request.message)
    if finding is not None and finding.fix is not None:
        fix = finding.fix
        return FixSuggestion(
            available=True,
            origin="static",
            edit=_edit_of(request.path, request.line, fix),
            explanation=f"Replaces `{fix.original}` with `{fix.replacement}`.",
        )
    if finding is not None and finding.needs_input:
        # The model is not asked: without the author's answer it can only invent one (a made-up WHERE condition).
        return FixSuggestion(available=False, reason=_NEEDS_INPUT)

    # Keyed by the text itself, so a changed file is a new question and an unchanged one reuses the answer.
    key = (user_id, source_hash(source), request.path, request.line, request.category, request.message, request.suggestion)
    remembered = _recall(key)
    if remembered is not None:
        return remembered

    written = model_fix(
        language=language, path=request.path, source=source, line=request.line, category=request.category,
        severity=request.severity, message=request.message, suggestion=request.suggestion,
    )
    if written.edit is None:
        suggestion = FixSuggestion(available=False, reason=written.reason)
        if "right now" not in written.reason:  # a failed call is worth trying again; a considered "no" is not
            _remember(key, suggestion)
        return suggestion

    suggestion = FixSuggestion(
        available=True,
        origin="llm",
        edit=FixEdit(path=request.path, original=written.edit.original, replacement=written.edit.replacement, line=request.line),
        explanation=written.explanation or None,
    )
    _remember(key, suggestion)
    return suggestion


def suggest_all(user_id: str, project_id: str, request: FixAllRequest) -> FixAll:
    """Every mechanical fix for the findings, across files. The model is not asked for anything."""
    project = store.owned_project(user_id, project_id, "id, head_version_id")
    if request.analysis_id:
        analysis = _analysis_of(user_id, project, request.analysis_id)
        saved = history.get_analysis(user_id, analysis["id"])
        findings = [(review.path, issue) for review in saved.result.files if review.status == "ok" for issue in review.issues]
    else:
        analysis = None
        findings = [(ref.path, ref) for ref in request.issues or []]

    current = _working_copy(project["id"]) if analysis is None or not analysis.get("version_id") else None
    sources: dict[str, str | None] = {}
    edits: list[FixEdit] = []
    for path, finding in findings:
        if path not in sources:
            sources[path] = _source_of(user_id, project, analysis, path, current)[0]
        source = sources[path]
        if source is None:
            continue
        fix = static_fix(versions.language_of(path), source, finding.line, finding.category, finding.message)
        if fix is None:
            continue
        edit = _edit_of(path, finding.line, fix)
        if edit not in edits:
            edits.append(edit)
    return FixAll(edits=edits[:_MAX_ALL])


# ---------------------------------------------------------------- previewing and applying


def _apply_all(before: dict[str, str], edits: list[FixEdit]) -> dict[str, str]:
    """The files after every edit, applied in order (each sees the earlier ones' changes). Fails as a whole,
    naming the edit that could not be applied."""
    after = dict(before)
    for number, edit in enumerate(edits, start=1):
        if edit.path not in after:
            raise NotFound("File not found.")
        try:
            after[edit.path] = apply_edit(
                versions.language_of(edit.path), after[edit.path], Edit(edit.original, edit.replacement, edit.line)
            )
        except EditRejected as exc:
            where = f"Fix {number} of {len(edits)} ({edit.path}): " if len(edits) > 1 else ""
            raise FixRejected(where + str(exc)) from None
    if after == before:
        raise FixRejected("These changes would not alter any file.")
    return after


def preview(user_id: str, project_id: str, request: FixPreviewRequest) -> FixPreview:
    """What the edits would do to the project's current files. Writes nothing."""
    project = store.owned_project(user_id, project_id, "id, head_version_id")
    before = _working_copy(project["id"])
    after = _apply_all(before, request.edits)

    files = []
    for path in dict.fromkeys(edit.path for edit in request.edits):
        if after[path] == before[path]:
            continue
        added, removed = diffing.count_changes(before[path], after[path])
        files.append(
            FixFilePreview(path=path, diff=diffing.unified_diff(before[path], after[path], path), added=added, removed=removed)
        )
    return FixPreview(
        files=files,
        added=sum(file.added for file in files),
        removed=sum(file.removed for file in files),
        head_id=project.get("head_version_id"),
    )


def _message(request: FixApplyRequest) -> str:
    default = f"Fix in {request.edits[0].path}" if len(request.edits) == 1 else f"Applied {len(request.edits)} fixes"
    text = " ".join((request.message or "").split()) or default
    text = re.sub(r"[`\x00-\x1f]", "", text)
    return text if len(text) <= 120 else text[:119].rstrip() + "…"


def apply(user_id: str, project_id: str, request: FixApplyRequest) -> VersionNode:
    """Apply the edits to the project's current files and save the result as one new "fix" version."""
    project = store.owned_project(user_id, project_id, "id, head_version_id")
    if project.get("head_version_id") != request.expected_head:
        raise Conflict(_STALE)

    before = _working_copy(project["id"])
    after = _apply_all(before, request.edits)
    if sum(len(text.encode("utf-8")) for text in after.values()) > MAX_PROJECT_BYTES:
        raise TooLarge(f"A project can hold {MAX_PROJECT_BYTES // 1024} KB of code in total.")

    version_id = versions.commit(
        user_id,
        project["id"],
        request.expected_head,
        before,
        after,
        source="fix",
        message=_message(request),
        analysis_id=request.analysis_id,
    )
    if version_id is None:  # `_apply_all` refuses a no-op, so this is only a safeguard
        raise FixRejected("These changes would not alter any file.")
    return versions.get_version(user_id, project["id"], version_id)
