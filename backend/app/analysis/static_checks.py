"""A finding a language's static checks report without asking the model. Kept free of the LLM schemas so the
language registry can hold the checks without an import cycle; the pipeline turns these into `Issue`s."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class StaticFix:
    """An exact text edit that resolves a finding: `original` is copied from the file (so it can be found
    again), `replacement` is what it becomes."""

    original: str
    replacement: str


@dataclass(frozen=True)
class StaticIssue:
    line: int
    category: str  # a value of llm.schemas.FindingCategory
    severity: str  # "info" | "warning" | "error"
    message: str
    suggestion: str | None = None
    fix: StaticFix | None = None  # only for findings with one safe, mechanical answer
    # True when the answer depends on something only the author knows (which rows, which columns, which
    # privileges). Nobody, the model included, can write that fix from the file alone.
    needs_input: bool = False
