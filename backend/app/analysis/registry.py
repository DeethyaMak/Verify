from pathlib import PurePath

from app.analysis import ast_parser, javascript_parser, typescript_parser
from app.analysis.ast_parser import AstSummary

_PARSERS = {
    "python": ast_parser.parse,
    "typescript": typescript_parser.parse,
    "javascript": javascript_parser.parse,
}


_EXTENSIONS = {
    ".py": "python",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".mts": "typescript",
    ".cts": "typescript",
    ".java": "java",
}


def detect_language(filename: str) -> str:
    extension = PurePath(filename).suffix.lower()
    try:
        return _EXTENSIONS[extension]
    except KeyError:
        raise ValueError(
            f"Cannot detect language from filename {filename!r}. "
            f"Supported extensions: {sorted(_EXTENSIONS)}"
        ) from None


def parse(source: str, language: str) -> AstSummary:
    try:
        parser = _PARSERS[language]
    except KeyError:
        raise ValueError(
            f"Unsupported language: {language!r}. "
            f"Supported languages: {sorted(_PARSERS)}"
        ) from None
    return parser(source)
