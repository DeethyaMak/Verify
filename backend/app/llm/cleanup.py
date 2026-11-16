"""Enforces the reporting rules on what the model returns, since a small model does not always follow them.

Pure and deterministic. It drops findings that point past the end of the file, collapses near-duplicates
(keeping the most severe), and keeps only the most important ones.
"""

from __future__ import annotations

import re

from app.llm.schemas import Issue, ProjectIssue

_SEVERITY_RANK = {"error": 0, "warning": 1, "info": 2}
_STOPWORDS = frozenset(
    "the and for that this with are but not can may has have was were its into from when which will would could "
    "should than then also only more such each other any all one two use used using without within".split()
)


_CITATION = re.compile(r"^\s*per [^:\n]{1,130}:\s*", re.IGNORECASE)


def _words(text: str) -> set[str]:
    # A finding from the user's documents starts "Per <document name>:". That prefix is shared by all of them, so
    # leaving it in would make different findings from one document look like repeats of each other.
    text = _CITATION.sub("", text)
    return {word for word in re.findall(r"[a-z_][a-z0-9_]{2,}", text.lower()) if word not in _STOPWORDS}


def similarity(a: str, b: str) -> float:
    """Share of distinct words two messages have in common (0 to 1)."""
    first, second = _words(a), _words(b)
    union = first | second
    return len(first & second) / len(union) if union else 0.0


def is_duplicate_issue(a: Issue, b: Issue) -> bool:
    """The same problem said twice: alike in wording and in category, or on the same line."""
    sim = similarity(a.message, b.message)
    return (a.category == b.category and sim >= 0.5) or (a.line == b.line and sim >= 0.35)


def is_duplicate_project_issue(a: ProjectIssue, b: ProjectIssue) -> bool:
    # Conservative on purpose: two different problems can involve the same pair of files, so the wording
    # has to agree too. The prompt and the cap on the number of findings handle the rest.
    sim = similarity(a.message, b.message)
    return (set(a.files) == set(b.files) and sim >= 0.3) or sim >= 0.6


def clean_issues(issues: list[Issue], line_count: int, max_issues: int, max_info: int | None = None) -> list[Issue]:
    """Findings on lines that exist, one per problem, most severe first, at most `max_issues`.

    `max_info` limits the lowest-priority ("info") findings, which is where a model's padding ends up."""
    valid = []
    for issue in issues:
        if line_count > 0 and issue.line > line_count:
            continue  # points past the end of the file, so it was not read from this code
        valid.append(issue if issue.line >= 1 else issue.model_copy(update={"line": 1}))

    kept: list[Issue] = []
    info_kept = 0
    for issue in sorted(valid, key=lambda i: (_SEVERITY_RANK[i.severity.value], i.line)):
        if any(is_duplicate_issue(issue, other) for other in kept):
            continue
        if issue.severity.value == "info":
            if max_info is not None and info_kept >= max_info:
                continue
            info_kept += 1
        kept.append(issue)
    return kept[:max_issues]


def clean_project_issues(issues: list[ProjectIssue], max_issues: int) -> list[ProjectIssue]:
    kept: list[ProjectIssue] = []
    for issue in sorted(issues, key=lambda i: _SEVERITY_RANK[i.severity.value]):
        if not any(is_duplicate_project_issue(issue, other) for other in kept):
            kept.append(issue)
    return kept[:max_issues]
