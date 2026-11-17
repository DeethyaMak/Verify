"""Applying a text edit to a file, safely. Pure functions: no database, no model.

An edit names the text to replace (`original`) rather than line numbers, because lines shift as a file
changes and a model's line numbers are unreliable. The text must be found exactly; if it is missing or
ambiguous the edit is refused, never guessed. After the edit the file is parsed again, and an edit that
leaves a working file with syntax errors is refused too."""

from __future__ import annotations

from dataclasses import dataclass

from app.analysis.registry import syntax_errors_for


class EditRejected(Exception):
    """The edit cannot be applied automatically; the message says why, for the user."""


@dataclass(frozen=True)
class Edit:
    original: str
    replacement: str
    line: int | None = None  # where the finding was; only used to choose between identical matches


def _offsets(content: str, original: str) -> list[int]:
    found, start = [], content.find(original)
    while start != -1:
        found.append(start)
        start = content.find(original, start + 1)
    return found


def locate(content: str, edit: Edit) -> int:
    """Where `edit.original` starts in `content`. One match is used as it is; several are told apart by the
    hint line (the match on or nearest to it) and refused when that does not settle it."""
    if not edit.original:
        raise EditRejected("There is no text to replace.")
    offsets = _offsets(content, edit.original)
    if not offsets:
        raise EditRejected("The code to change was not found in the file. It may already have been changed.")
    if len(offsets) == 1:
        return offsets[0]
    if edit.line is None:
        raise EditRejected("That code appears more than once, so it cannot be changed automatically.")

    height = edit.original.count("\n")

    def distance(offset: int) -> int:
        first = content.count("\n", 0, offset) + 1
        last = first + height
        return 0 if first <= edit.line <= last else min(abs(first - edit.line), abs(last - edit.line))

    ranked = sorted(offsets, key=distance)
    if distance(ranked[0]) == distance(ranked[1]):
        raise EditRejected("That code appears more than once, so it cannot be changed automatically.")
    return ranked[0]


def apply_edit(language: str | None, content: str, edit: Edit) -> str:
    """The file with the edit applied. Raises EditRejected when it cannot be done safely."""
    if edit.original == edit.replacement:
        raise EditRejected("This change would not alter the file.")
    start = locate(content, edit)
    updated = content[:start] + edit.replacement + content[start + len(edit.original) :]

    count_errors = syntax_errors_for(language) if language else None
    if count_errors is not None and count_errors(updated) > count_errors(content):
        raise EditRejected("This change would leave the file with a syntax error, so it was not applied.")
    return updated
