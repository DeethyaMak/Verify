"""Heuristic estimate of how long an audit will take (FE-04F), computed from request shape
alone -- file count, total size, distinct languages, and reference-document workload. Never
parses or reviews the input, and never calls the model: this has to stay cheap enough to call
on every keystroke/file change from the New Analysis sidebar.

Deliberately simple and deterministic so it is easy to test and tune. Swap the body of
`estimate_seconds` for a historical-duration model later without changing `/review/estimate`'s
request/response shape (see docs/issues/FE-04F).
"""

from __future__ import annotations

BASE_SECONDS = 5
PER_FILE_SECONDS = 6
PER_KB_SECONDS = 0.4
PER_EXTRA_LANGUAGE_SECONDS = 2  # mixing several languages into one request adds a little overhead
PER_DOCUMENT_SECONDS = 3  # each reference document the review is judged against adds work

MIN_SECONDS = 5
MAX_SECONDS = 600  # keeps the label sane for very large uploads


def estimate_seconds(*, file_count: int, total_bytes: int, language_count: int, document_count: int) -> int:
    """A deterministic estimate, in whole seconds, from request shape alone. Never reads file or
    snippet contents -- only their counts/sizes."""
    kilobytes = max(total_bytes, 0) / 1024
    raw = (
        BASE_SECONDS
        + max(file_count, 0) * PER_FILE_SECONDS
        + kilobytes * PER_KB_SECONDS
        + max(language_count - 1, 0) * PER_EXTRA_LANGUAGE_SECONDS
        + max(document_count, 0) * PER_DOCUMENT_SECONDS
    )
    return max(MIN_SECONDS, min(MAX_SECONDS, round(raw)))


def estimate_label(seconds: int) -> str:
    """Human copy for the readiness card's detail line, in the design's "under 1 min" / "1–2 min" style."""
    minutes = seconds / 60
    if minutes < 1:
        return "under 1 min"
    if minutes <= 2:
        return "1–2 min"
    if minutes <= 5:
        return "2–5 min"
    return f"~{round(minutes)} min"
