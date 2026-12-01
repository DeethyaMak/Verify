"""The one list of supported languages. To add a language: write its parser, add a `Language` entry here,
and add a hint for it in llm/prompts.py (a test fails until you do). The frontend lists languages and
file extensions too (lib/languages.ts, file-validation.ts); a test keeps it in step with this list."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import PurePath
from typing import Callable

from app.analysis import (
    ast_parser, cpp_parser, java_parser, javascript_parser, resolvers, sql_checks, sql_parser, typescript_parser,
)
from app.analysis.ast_parser import AstSummary
from app.analysis.static_checks import StaticIssue


@dataclass(frozen=True)
class Language:
    name: str  # the value the API takes and returns, e.g. "python"
    label: str  # for people, e.g. "Python"
    extensions: tuple[str, ...]
    parse: Callable[[str], AstSummary]
    # How this language's imports map to uploaded files. None: files are reviewed alone, with no graph edges.
    resolver: resolvers.Resolver | None = None
    # Findings that need no model (a missing WHERE, say); the model is told about them and does not repeat them.
    checks: Callable[[str], list[StaticIssue]] | None = None
    # How the static summary in the prompt describes a file, when "functions and classes" would mislead.
    describe: Callable[[AstSummary], str] | None = None
    # How many syntax errors a file has (0 when it parses). Lets an edit be refused if it breaks the file.
    syntax_errors: Callable[[str], int] | None = None


LANGUAGES: tuple[Language, ...] = (
    Language(
        "python", "Python", (".py",), ast_parser.parse, resolvers.resolve_python, syntax_errors=ast_parser.syntax_errors
    ),
    Language(
        "javascript",
        "JavaScript",
        (".js", ".jsx", ".mjs", ".cjs"),
        javascript_parser.parse,
        resolvers.resolve_js,
        syntax_errors=javascript_parser.syntax_errors,
    ),
    Language(
        "typescript",
        "TypeScript",
        (".ts", ".tsx", ".mts", ".cts"),
        typescript_parser.parse,
        resolvers.resolve_js,
        syntax_errors=typescript_parser.syntax_errors,
    ),
    Language(
        "java", "Java", (".java",), java_parser.parse, resolvers.resolve_java, syntax_errors=java_parser.syntax_errors
    ),
    Language(
        "cpp",
        "C++",
        (".cpp", ".cc", ".cxx", ".c++", ".hpp", ".hh", ".hxx", ".h"),  # `.h` could be C; the C++ grammar reads it
        cpp_parser.parse,
        resolvers.resolve_cpp,
        syntax_errors=cpp_parser.syntax_errors,
    ),
    Language(
        "sql",
        "SQL",
        (".sql",),
        sql_parser.parse,
        resolvers.resolve_sql,
        checks=sql_checks.check,
        describe=sql_parser.describe,
        syntax_errors=sql_parser.syntax_errors,
    ),
)

_BY_NAME = {language.name: language for language in LANGUAGES}
_BY_EXTENSION = {extension: language.name for language in LANGUAGES for extension in language.extensions}


def detect_language(filename: str) -> str:
    extension = PurePath(filename).suffix.lower()
    try:
        return _BY_EXTENSION[extension]
    except KeyError:
        raise ValueError(
            f"Cannot detect language from filename {filename!r}. "
            f"Supported extensions: {sorted(_BY_EXTENSION)}"
        ) from None


def is_supported(language: str) -> bool:
    return language in _BY_NAME


def parse(source: str, language: str) -> AstSummary:
    try:
        spec = _BY_NAME[language]
    except KeyError:
        raise ValueError(
            f"Unsupported language: {language!r}. "
            f"Supported languages: {sorted(_BY_NAME)}"
        ) from None
    return spec.parse(source)


def resolver_for(language: str) -> resolvers.Resolver | None:
    spec = _BY_NAME.get(language)
    return spec.resolver if spec else None


def checks_for(language: str) -> Callable[[str], list[StaticIssue]] | None:
    spec = _BY_NAME.get(language)
    return spec.checks if spec else None


def describe_for(language: str) -> Callable[[AstSummary], str] | None:
    spec = _BY_NAME.get(language)
    return spec.describe if spec else None


def syntax_errors_for(language: str) -> Callable[[str], int] | None:
    spec = _BY_NAME.get(language)
    return spec.syntax_errors if spec else None
