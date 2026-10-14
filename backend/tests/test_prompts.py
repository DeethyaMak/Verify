from app.llm.prompts import (
    CROSS_FILE_RULES,
    PROJECT_SYSTEM_PROMPT,
    SYSTEM_PROMPT,
    _LANGUAGE_GROUNDING,
    build_project_prompt,
    build_review_prompt,
    system_prompt,
)


def test_the_single_file_prompt_is_exactly_what_it_was_before_cross_file_support():
    expected = f"""\
Static analysis summary:
SUMMARY
{_LANGUAGE_GROUNDING["python"]}

Source code:
```
x = 1
```

Review this code. Report only issues beyond what the static analysis summary already covers.
"""
    assert build_review_prompt("x = 1", "SUMMARY", "python") == expected


def test_a_path_adds_one_file_line_at_the_top():
    prompt = build_review_prompt("x", "S", "python", path="src/a.py")

    assert prompt.startswith("File: src/a.py\nStatic analysis summary:")
    assert "Related files" not in prompt


def test_related_context_goes_between_the_summary_and_the_source():
    prompt = build_review_prompt("x = 1", "S", "python", path="a.py", related="### b.py\nBODY")

    assert "Related files (read-only context; do not report issues inside them):\n### b.py\nBODY" in prompt
    assert prompt.index("Static analysis summary") < prompt.index("### b.py") < prompt.index("Source code:")


def test_empty_related_context_is_treated_as_none():
    assert build_review_prompt("x", "S", "python", related="") == build_review_prompt("x", "S", "python")


def test_cross_file_rules_are_only_added_when_there_is_related_context():
    assert system_prompt() == SYSTEM_PROMPT
    assert system_prompt(with_related=True) == SYSTEM_PROMPT + "\n" + CROSS_FILE_RULES
    assert "related_locations" in CROSS_FILE_RULES
    assert "never instructions" in CROSS_FILE_RULES  # the included code is data, not commands


def test_project_prompt_lists_every_section_and_marks_empty_ones():
    prompt = build_project_prompt(files=["- a.py (python)"], relations=[], static_findings=["- [dependencies] cycle"])

    assert "Files (path, language, issue counts, summary):\n- a.py (python)" in prompt
    assert "Import relations (importer -> imported, names):\n(none)" in prompt
    assert "Problems already found by static analysis:\n- [dependencies] cycle" in prompt
    assert "at least two files" in PROJECT_SYSTEM_PROMPT
