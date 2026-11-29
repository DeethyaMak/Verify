"""A saved analysis as a Markdown report. Pure: the same analysis always gives the same text.

Findings, summaries, paths and project details come from the model or the user, so all of them are escaped
or put in code: none of it can add headings, HTML, images or links with hidden targets to the report. Source
files are not included, though a finding or its suggestion may quote code."""

from __future__ import annotations

import re
from collections import Counter
from datetime import datetime, timezone

from app.db.models import SavedAnalysis
from app.llm.schemas import FileReview, Issue, ProjectIssue, ReferenceUsed

DISCLAIMER = (
    "Findings come from automated checks and a language model. They can be wrong or incomplete, "
    "and this report is not a security audit."
)

_SEVERITIES = ("error", "warning", "info")
# Control characters and the invisible ones that reorder text; line breaks and tabs are kept.
_UNSAFE = re.compile("[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]")
_CODE_SPAN = re.compile(r"((?<![`\\])`(?!`)[^`\n]+`(?!`))")


def _clean(text: str) -> str:
    return _UNSAFE.sub("", text.replace("\r\n", "\n").replace("\r", "\n"))


def _one_line(text: str) -> str:
    return " ".join(_clean(text).split())


def _escape(text: str) -> str:
    text = text.replace("\\", "\\\\")
    for char in "`*~":
        text = text.replace(char, "\\" + char)
    text = re.sub(r"(?<![^\W_])_|_(?![^\W_])", r"\\_", text)  # not the ones inside snake_case
    text = re.sub(r"<(?=[A-Za-z/!?])", "&lt;", text)  # no HTML tags or <autolinks>
    return re.sub(r"\](?=[(\[:])", r"\\]", text)  # no links or images


def inline(text: str) -> str:
    """Untrusted text on one line. A `code span` stays one (nothing in it is interpreted); the rest is escaped."""
    parts = _CODE_SPAN.split(_one_line(text))
    result = "".join(part if index % 2 else _escape(part) for index, part in enumerate(parts))
    # A first character that would turn the line into a heading, quote or list.
    result = re.sub(r"^([#>+=-])", r"\\\1", result)
    return re.sub(r"^(\d{1,9})([.)])", r"\1\\\2", result)


def _longest_backtick_run(text: str) -> int:
    return max((len(run) for run in re.findall(r"`+", text)), default=0)


def code(text: str) -> str:
    text = _one_line(text)
    ticks = "`" * (_longest_backtick_run(text) + 1)
    pad = " " if text.startswith("`") or text.endswith("`") else ""
    return f"{ticks}{pad}{text}{pad}{ticks}"


def _suggestion(text: str) -> list[str]:
    """One line of advice as text; several lines (usually code) as a block that keeps them as written."""
    body = _clean(text).strip("\n").rstrip()
    if "\n" not in body:
        return [f"  - Suggestion: {inline(body)}"]
    fence = "`" * max(3, _longest_backtick_run(body) + 1)
    return ["  - Suggestion:", "", f"    {fence}", *(f"    {line}".rstrip() for line in body.split("\n")), f"    {fence}"]


def _label(value: str) -> str:
    return value.replace("_", " ")


def _when(created_at: str) -> str:
    try:
        moment = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
    except ValueError:
        return inline(created_at)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")


def _rank(severity: str) -> int:
    return _SEVERITIES.index(severity) if severity in _SEVERITIES else len(_SEVERITIES)


def _file_issue(issue: Issue) -> list[str]:
    lines = [
        f"- **{issue.severity.value.capitalize()}** · {_label(issue.category.value)} · line {issue.line}: "
        f"{inline(issue.message)}"
    ]
    if issue.related_locations:
        places = ", ".join(
            code(place.file) + (f" line {place.line}" if place.line else "") for place in issue.related_locations
        )
        lines.append(f"  - Also involves: {places}")
    if issue.suggestion and issue.suggestion.strip():
        lines += _suggestion(issue.suggestion)
    return lines


def _project_issue(issue: ProjectIssue) -> list[str]:
    lines = [f"- **{issue.severity.value.capitalize()}** · {_label(issue.category.value)}: {inline(issue.message)}"]
    if issue.files:
        lines.append(f"  - Files: {', '.join(code(path) for path in issue.files)}")
    if issue.suggestion and issue.suggestion.strip():
        lines += _suggestion(issue.suggestion)
    return lines


def _file(review: FileReview) -> list[str]:
    language = f" ({inline(review.language)})" if review.language else ""
    lines = [f"### {code(review.path)}{language}", ""]
    if review.summary:
        lines += [inline(review.summary), ""]
    issues = sorted(review.issues, key=lambda i: (_rank(i.severity.value), i.line, i.category.value, i.message))
    for issue in issues:
        lines += _file_issue(issue)
    if not issues:
        lines.append("No findings.")
    return [*lines, ""]


def _documents(reference: ReferenceUsed) -> list[str]:
    lines = ["## Documents used", ""]
    for document in reference.documents:
        trimmed = (
            f": trimmed, {document.chars_used:,} of {document.chars_total:,} characters used"
            if document.chars_used < document.chars_total
            else ""
        )
        lines.append(f"- {inline(document.name)} ({inline(document.kind)}){trimmed}")
    return [*lines, ""]


def render_markdown(analysis: SavedAnalysis, model: str | None = None) -> str:
    result = analysis.result
    reviews = sorted(result.files, key=lambda review: review.path)
    failed = [review for review in reviews if review.status == "error"]
    reviewed = [review for review in reviews if review.status == "ok"]
    project_issues = sorted(
        result.project.issues if result.project else [],
        key=lambda i: (_rank(i.severity.value), i.category.value, i.message, i.files),
    )
    severities = Counter(issue.severity.value for review in reviews for issue in review.issues)
    severities.update(issue.severity.value for issue in project_issues)

    title = f"# Verify report: {inline(analysis.project_name)}" if analysis.project_name else "# Verify report"
    lines = [title, "", f"- Analysis ID: {code(analysis.id)}", f"- Analyzed: {_when(analysis.created_at)}"]
    if model:
        lines.append(f"- Model: {code(model)}")
    if analysis.primary_goal:
        lines.append(f"- Primary goal: {inline(analysis.primary_goal)}")
    if analysis.framework:
        lines.append(f"- Framework: {inline(analysis.framework)}")
    not_reviewed = f" ({len(failed)} could not be reviewed)" if failed else ""
    lines += [f"- Files: {len(reviews)}{not_reviewed}", "", f"> {DISCLAIMER}", ""]

    lines += ["## Summary", "", "| Severity | Findings |", "|---|---|"]
    lines += [f"| {severity.capitalize()} | {severities[severity]} |" for severity in _SEVERITIES]
    lines += [f"| **Total** | **{sum(severities.values())}** |", ""]

    # Near the top, so a file that was never reviewed is not mistaken for a clean one.
    if failed:
        lines += ["## Files not reviewed", ""]
        lines += [f"- {code(review.path)}: {inline(review.error or 'The review failed.')}" for review in failed]
        lines.append("")

    if result.project and (result.project.summary or project_issues):
        lines += ["## Project-wide findings", ""]
        if result.project.summary:
            lines += [inline(result.project.summary), ""]
        for issue in project_issues:
            lines += _project_issue(issue)
        if not project_issues:
            lines.append("No findings that span several files.")
        lines.append("")

    if reviewed:
        lines += ["## Findings by file", ""]
        for review in reviewed:
            lines += _file(review)

    if result.reference and result.reference.documents:
        lines += _documents(result.reference)

    return "\n".join(lines).rstrip() + "\n"
