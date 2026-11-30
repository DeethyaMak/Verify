"""Line diffs between versions of a file. Pure functions: no database, no I/O."""

from __future__ import annotations

import difflib
from typing import Any

Change = dict[str, Any]  # {"path", "status": "added" | "modified" | "deleted", "added", "removed"}

_VERBS = {"added": "added", "modified": "updated", "deleted": "deleted"}


def _lines(text: str | None) -> list[str]:
    return text.splitlines() if text else []


def count_changes(old: str | None, new: str | None) -> tuple[int, int]:
    """(lines added, lines removed) going from `old` to `new`. None means the file does not exist."""
    added = removed = 0
    for tag, old_start, old_end, new_start, new_end in difflib.SequenceMatcher(
        None, _lines(old), _lines(new), autojunk=False
    ).get_opcodes():
        if tag in ("replace", "delete"):
            removed += old_end - old_start
        if tag in ("replace", "insert"):
            added += new_end - new_start
    return added, removed


def unified_diff(old: str | None, new: str | None, path: str) -> str:
    """A unified diff with 3 lines of context; empty when nothing differs."""
    return "\n".join(
        difflib.unified_diff(
            _lines(old),
            _lines(new),
            "/dev/null" if old is None else f"a/{path}",
            "/dev/null" if new is None else f"b/{path}",
            n=3,
            lineterm="",
        )
    )


def changes_between(before: dict[str, str], after: dict[str, str]) -> list[Change]:
    """Per-file changes from one snapshot ({path: text}) to the next, sorted by path."""
    changes: list[Change] = []
    for path in sorted(before.keys() | after.keys()):
        old, new = before.get(path), after.get(path)
        if old == new:
            continue
        status = "added" if old is None else "deleted" if new is None else "modified"
        added, removed = count_changes(old, new)
        changes.append({"path": path, "status": status, "added": added, "removed": removed})
    return changes


def describe_changes(changes: list[Change]) -> str:
    """A short commit message: names the files for a small change, counts them otherwise."""
    if not changes:
        return "No changes"
    statuses = {change["status"] for change in changes}
    if len(changes) <= 3 and len(statuses) == 1:
        verb = _VERBS[changes[0]["status"]].capitalize()
        return f"{verb} {', '.join(change['path'] for change in changes)}"

    parts = []
    for status in ("added", "modified", "deleted"):
        count = sum(change["status"] == status for change in changes)
        if count:
            parts.append(f"{_VERBS[status]} {count} file{'' if count == 1 else 's'}")
    text = ", ".join(parts)
    return text[0].upper() + text[1:]
