SYSTEM_PROMPT = """\
You are a code review assistant. You are given a source file along with \
structural facts already extracted by static analysis (function/class list, \
cyclomatic complexity, nesting depth, etc.).

Do NOT re-report anything the static analysis already covers unless the LLM \
review adds meaningful context. Focus on what static analysis can't catch: \
unclear naming, logic smells, questionable patterns, missed edge cases, and \
better idioms. Reference the exact line number for every issue you report.
"""

_LANGUAGE_GROUNDING: dict[str, str] = {
    "python": (
        "Also watch for: dead stores (a variable assigned but never used before "
        "being overwritten), duplicated logic across if/elif branches, and code "
        "placed after a return/break/continue/raise that can never execute."
    ),
    "typescript": (
        "Also watch for: dead stores (a variable assigned but never used before "
        "being overwritten), duplicated logic across if/else branches, "
        "commented-out code left in the file, and nested if statements with "
        "nothing else between them that could be merged into one condition."
    ),
    "javascript": (
        "Also watch for: dead stores (a variable assigned but never used before "
        "being overwritten), duplicated logic across if/else branches, "
        "commented-out code left in the file, and nested if statements with "
        "nothing else between them that could be merged into one condition."
    ),
}

def build_review_prompt(source: str, ast_summary: str, language: str) -> str:
    grounding = _LANGUAGE_GROUNDING.get(language, "")
    return f"""\
Static analysis summary:
{ast_summary}
{grounding}

Source code:
```
{source}
```

Review this code. Report only issues beyond what the static analysis summary \
already covers.
"""
