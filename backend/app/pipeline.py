from app.analysis.ast_parser import AstSummary
from app.analysis.registry import parse
from app.config import MODEL_NAME
from app.llm.client import get_client
from app.llm.prompts import SYSTEM_PROMPT, build_review_prompt
from app.llm.schemas import ReviewResult


def review_code(source: str, language: str) -> ReviewResult:
    ast_summary = parse(source, language)
    prompt = build_review_prompt(source, _format_ast_summary(ast_summary), language)

    return get_client().chat.completions.create(
        model=MODEL_NAME,
        response_model=ReviewResult,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ],
    )


def _format_ast_summary(summary: AstSummary) -> str:
    lines = [
        f"{len(summary.functions)} top-level function(s), "
        f"{len(summary.classes)} class(es), {summary.total_lines} total lines."
    ]
    for fn in summary.functions:
        lines.append(
            f"- function `{fn.name}` (lines {fn.line_start}-{fn.line_end}): "
            f"complexity={fn.complexity}, max_nesting={fn.max_nesting_depth}, "
            f"args={fn.arg_count}, docstring={'yes' if fn.has_docstring else 'no'}"
        )
    for cls in summary.classes:
        lines.append(
            f"- class `{cls.name}` (lines {cls.line_start}-{cls.line_end}), "
            f"{len(cls.methods)} method(s)"
        )
    return "\n".join(lines)
