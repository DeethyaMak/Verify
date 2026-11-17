import re

import pytest

from app.llm.prompts import SYSTEM_PROMPT, build_review_prompt, system_prompt
from app.llm.standards import CERT_RULES, CWE_IDS, OWASP_EDITION, OWASP_TOP_10, STANDARDS_RULES, cert_grounding


def test_every_review_is_told_about_the_owasp_top_10():
    assert STANDARDS_RULES in SYSTEM_PROMPT and system_prompt() == SYSTEM_PROMPT
    assert OWASP_EDITION == "2025" and len(OWASP_TOP_10) == 10
    assert [code for code, _ in OWASP_TOP_10] == [f"A{n:02d}" for n in range(1, 11)]
    for code, name in OWASP_TOP_10:
        assert f"{code} {name}" in SYSTEM_PROMPT


def test_the_cwe_list_is_well_formed_and_in_the_prompt():
    numbers = [number for number, _ in CWE_IDS]

    assert len(numbers) == len(set(numbers)) and numbers == sorted(numbers)
    assert {89, 79, 78, 798, 476, 416} <= set(numbers)
    assert all(f"CWE-{number} {name}" in SYSTEM_PROMPT for number, name in CWE_IDS)


def test_the_standards_are_labels_not_a_checklist():
    assert "not a checklist" in STANDARDS_RULES
    assert "only what you would report anyway" in STANDARDS_RULES
    assert "leave the tag off" in STANDARDS_RULES
    assert 'end its message with the tag in square brackets' in STANDARDS_RULES


@pytest.mark.parametrize("language", ["java", "cpp"])
def test_cert_rules_are_given_for_the_languages_that_have_a_cert_standard(language):
    title, rules = CERT_RULES[language]
    grounding = cert_grounding(language)
    prompt = build_review_prompt("x", "summary", language, "a.src")

    assert title in grounding and all(rule in grounding for rule, _ in rules)
    assert grounding in prompt
    assert all(re.fullmatch(r"[A-Z]{3}\d{2}-(J|CPP)", rule) for rule, _ in rules)


@pytest.mark.parametrize("language", ["python", "javascript", "typescript", "sql", "unknown"])
def test_other_languages_get_no_cert_rules_because_cert_does_not_cover_them(language):
    assert cert_grounding(language) == ""
    assert "CERT" not in build_review_prompt("x", "summary", language, "a.src")


def test_the_cert_standard_is_not_claimed_in_the_system_prompt_for_every_language():
    assert "CERT" not in SYSTEM_PROMPT  # it is added per language, so a Python review never sees it
