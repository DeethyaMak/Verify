from app.analysis import ast_parser, javascript_parser, typescript_parser
from app.analysis.ast_parser import AstSummary

_PARSERS = {
    "python": ast_parser.parse,
    "typescript": typescript_parser.parse,
    "javascript": javascript_parser.parse,
}


def parse(source: str, language: str) -> AstSummary:
    try:
        parser = _PARSERS[language]
    except KeyError:
        raise ValueError(
            f"Unsupported language: {language!r}. "
            f"Supported languages: {sorted(_PARSERS)}"
        ) from None
    return parser(source)
