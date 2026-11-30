import re
from pathlib import Path

from fastapi.testclient import TestClient

from app.analysis.registry import LANGUAGES, detect_language, parse, resolver_for
from app.llm.prompts import _LANGUAGE_GROUNDING
from main import app

FRONTEND = Path(__file__).resolve().parents[2] / "frontend" / "src"


def test_every_language_has_a_unique_name_and_unique_extensions():
    names = [language.name for language in LANGUAGES]
    extensions = [extension for language in LANGUAGES for extension in language.extensions]

    assert len(set(names)) == len(names)
    assert len(set(extensions)) == len(extensions)
    assert all(extension.startswith(".") and extension == extension.lower() for extension in extensions)


def test_every_extension_selects_its_own_language():
    for language in LANGUAGES:
        for extension in language.extensions:
            assert detect_language(f"file{extension}") == language.name


def test_every_language_parses_an_empty_file():
    for language in LANGUAGES:
        assert parse("", language.name).total_lines == 0


def test_every_language_has_prompt_guidance():
    # Adding a language to the registry without writing its hint in llm/prompts.py would quietly review it blind.
    assert {language.name for language in LANGUAGES} == set(_LANGUAGE_GROUNDING)


def test_every_language_that_has_imports_has_a_resolver():
    for language in LANGUAGES:
        assert resolver_for(language.name) is not None, language.name
    assert resolver_for("cobol") is None


def test_an_unknown_language_or_extension_says_what_is_supported():
    try:
        parse("x", "cobol")
    except ValueError as error:
        assert "java" in str(error)
    try:
        detect_language("a.cob")
    except ValueError as error:
        assert ".java" in str(error)


def test_the_languages_endpoint_lists_what_the_backend_can_review():
    body = TestClient(app).get("/languages").json()

    java = next(language for language in body if language["name"] == "java")
    assert java == {"name": "java", "label": "Java", "extensions": [".java"]}
    assert [language["name"] for language in body] == [language.name for language in LANGUAGES]


# The frontend keeps its own lists (the selector and the upload filter are synchronous), so this fails
# when the two drift apart. Skipped where the frontend folder is not checked out.


def _frontend(path: str) -> str:
    file = FRONTEND / path
    if not file.exists():
        import pytest

        pytest.skip("frontend not present")
    return file.read_text()


def test_the_frontend_offers_the_same_languages():
    options = set(re.findall(r'^\s*value: "(\w+)",', _frontend("lib/languages.ts"), re.MULTILINE))

    assert options == {language.name for language in LANGUAGES}


def test_the_frontend_accepts_the_same_file_extensions():
    accepted = set(re.findall(r'^\s*"(\.[\w+]+)",', _frontend("components/code-file-upload/file-validation.ts"), re.MULTILINE))

    assert accepted == {extension for language in LANGUAGES for extension in language.extensions}
