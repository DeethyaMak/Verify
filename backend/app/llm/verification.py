"""Decides how well a finding is supported (BE-RESULTS-03). Pure and deterministic, so the same code and finding
always get the same status, and nothing here depends on severity or on anything the model says about itself.

verified    a check that reads the code itself established it:
            - the per-file static checks (SQL files) and the project checks (circular imports, imports of files
              that were not uploaded, identical function bodies); or
            - a model finding about complexity inside a function whose measured cyclomatic complexity is over
              COMPLEXITY_LIMIT.
review      a model finding the backend can tie to the code, though not prove:
            - its message names something written within LINE_WINDOW lines of the line it reports, or
            - it involves files that really are linked by an import.
unverified  a model finding with neither, and every finding saved before this field existed.

"Review" means the finding points at real code, not that its reasoning was checked."""

from __future__ import annotations

import re

from app.analysis.ast_parser import AstSummary
from app.analysis.relations import ProjectGraph
from app.llm.schemas import IssueDraft, VerificationStatus

# McCabe's recommended upper limit for cyclomatic complexity (also NIST SP 500-235).
COMPLEXITY_LIMIT = 10
# Models often cite a line or two off, and one statement can span several lines.
LINE_WINDOW = 2

_ABOUT_COMPLEXITY = re.compile(r"cyclomatic|complex|branch", re.IGNORECASE)
_BACKTICKED = re.compile(r"`([^`\n]+)`")
_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]{2,}")
# Text added around a finding that is not about the code: "Per <document>:" and "[OWASP ...]"-style labels.
_NOT_ABOUT_THE_CODE = re.compile(r"^\s*per [^:\n]{1,130}:|\[(?:OWASP|CWE|CERT)\b[^\]]*\]", re.IGNORECASE)
# Words that are both ordinary English and common in code, so sharing one says nothing.
_COMMON_WORDS = frozenset(
    "and any are but can class const def else false for from function has import into let may new none not null "
    "return self should static that the then this true use used var void when which while will with".split()
)


def classify_issue(issue: IssueDraft, source_lines: list[str], summary: AstSummary) -> VerificationStatus:
    """The status of a finding the model reported in one file. `issue.related_locations` must already hold only
    files the model was shown, which are files linked to this one by an import."""
    if _complexity_measured(issue, summary):
        return VerificationStatus.verified
    if issue.related_locations or _names_code_near(issue.message, source_lines, issue.line):
        return VerificationStatus.review
    return VerificationStatus.unverified


def classify_project_issue(files: list[str], graph: ProjectGraph) -> VerificationStatus:
    """The status of a cross-file finding the model reported."""
    named = set(files)
    linked = any(edge.source in named and edge.target in named for edge in graph.edges)
    return VerificationStatus.review if linked else VerificationStatus.unverified


def _complexity_measured(issue: IssueDraft, summary: AstSummary) -> bool:
    if issue.category.value != "complexity" or not _ABOUT_COMPLEXITY.search(issue.message):
        return False
    functions = [*summary.functions, *(method for cls in summary.classes for method in cls.methods)]
    around = [f for f in functions if f.line_start <= issue.line <= f.line_end]
    if not around:
        return False
    innermost = min(around, key=lambda f: f.line_end - f.line_start)
    return innermost.complexity > COMPLEXITY_LIMIT


def _names_code_near(message: str, source_lines: list[str], line: int) -> bool:
    nearby = "\n".join(source_lines[max(line - 1 - LINE_WINDOW, 0) : line + LINE_WINDOW])
    if not nearby.strip():
        return False
    text = _NOT_ABOUT_THE_CODE.sub(" ", message)
    if any(quoted.strip() and quoted.strip() in nearby for quoted in _BACKTICKED.findall(text)):
        return True
    in_code = {name.lower() for name in _NAME.findall(nearby)}
    return any(name.lower() in in_code - _COMMON_WORDS for name in _NAME.findall(text))
