SYSTEM_PROMPT = """\
You are a code review assistant. You are given a source file along with \
structural facts already extracted by static analysis (function/class list, \
cyclomatic complexity, nesting depth, etc.).

Do NOT re-report anything the static analysis already covers unless the LLM \
review adds meaningful context. Focus on what static analysis can't catch: \
unclear naming, logic smells, questionable patterns, missed edge cases, and \
better idioms. Reference the exact line number for every issue you report.
"""


def build_review_prompt(source: str, ast_summary: str) -> str:
    return f"""\
Static analysis summary:
{ast_summary}

Source code:
```
{source}
```

Review this code. Report only issues beyond what the static analysis summary \
already covers.
"""
