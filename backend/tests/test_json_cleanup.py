import json

import httpx
import pytest
from openai import OpenAI
from pydantic import ValidationError

from app.llm.client import build_client, raw_output
from app.llm.json_cleanup import parse_or_repair, repair_json
from app.llm.schemas import ReviewResult

ISSUE = '{"line": 3, "category": "naming", "severity": "info", "message": "Per Standards: bad name", "suggestion": null, "related_locations": []}'
OTHER = ISSUE.replace('"line": 3', '"line": 9').replace("bad name", "no docstring")
GOOD = f'{{"summary": "ok", "issues": [{ISSUE}, {OTHER}]}}'


def issues_of(text: str) -> list[int]:
    return [issue["line"] for issue in json.loads(text)["issues"]]


# ---------------------------------------------------------------- the repairs


def key_must_be_a_string(text: str) -> bool:
    try:
        ReviewResult.model_validate_json(text)
    except ValidationError as exc:
        return "key must be a string" in str(exc)
    return False


def test_valid_json_is_never_touched():
    assert parse_or_repair(GOOD) == GOOD
    assert parse_or_repair(json.dumps(json.loads(GOOD), indent=2)) == json.dumps(json.loads(GOOD), indent=2)


def test_the_reported_failure_a_list_closed_too_early_is_fixed():
    # The issues list is closed after the first item, then the model carries on with more: ", {" where an
    # object expects a key. This is what pydantic reports as "key must be a string".
    broken = f'{{"summary": "ok", "issues": [{ISSUE}], {OTHER}]}}'
    assert key_must_be_a_string(broken)

    fixed = parse_or_repair(broken)

    assert json.loads(fixed) == json.loads(GOOD)
    assert len(ReviewResult.model_validate_json(fixed).issues) == 2


@pytest.mark.parametrize(
    "mistake",
    [
        lambda s: s.replace('"line": 3', "line: 3"),  # unquoted key
        lambda s: s.replace('"line": 3', 'line": 3'),  # opening quote forgotten
        lambda s: s.replace('"line": 3', "'line': 3"),  # single-quoted key
        lambda s: s.replace('"info",', '"info",,'),  # doubled comma
        lambda s: s.replace('"line": 3,', '"line": 3, // the line\n'),  # a comment
        lambda s: s.replace('"line": 3,', '"line": 3, /* note */'),
    ],
)
def test_each_mistake_that_pydantic_reports_as_key_must_be_a_string_is_fixed(mistake):
    broken = mistake(GOOD)
    assert key_must_be_a_string(broken)

    assert json.loads(parse_or_repair(broken)) == json.loads(GOOD)


def test_a_stray_closing_brace_after_an_item_is_dropped():
    broken = GOOD.replace(f"{ISSUE}, {OTHER}", f"{ISSUE}}}, {OTHER}")
    with pytest.raises(ValidationError):
        ReviewResult.model_validate_json(broken)

    assert json.loads(parse_or_repair(broken)) == json.loads(GOOD)


def test_a_trailing_comma_in_an_object_or_array_is_removed():
    assert issues_of(parse_or_repair(GOOD.replace('"related_locations": []}', '"related_locations": [],}', 1))) == [3, 9]
    assert issues_of(parse_or_repair(GOOD.replace(f"{OTHER}]", f"{OTHER},]"))) == [3, 9]


def test_a_missing_comma_between_items_is_added():
    assert issues_of(parse_or_repair(GOOD.replace(f"{ISSUE}, {OTHER}", f"{ISSUE}\n{OTHER}"))) == [3, 9]


def test_markdown_fences_and_chatter_around_the_json_are_dropped():
    assert issues_of(parse_or_repair(f"```json\n{GOOD}\n```")) == [3, 9]
    assert issues_of(parse_or_repair(f"Here is the review:\n{GOOD}\nHope that helps!")) == [3, 9]


def test_newlines_inside_a_string_are_kept():
    text = '{"summary": "line one\nline two", "issues": [],}'.replace("\\n", "\n")

    assert json.loads(parse_or_repair(text))["summary"] == "line one\nline two"


def test_an_answer_cut_off_inside_an_item_drops_only_that_item():
    cut = GOOD[: GOOD.index('"line": 9') + 4]  # stops inside the second issue

    repaired = json.loads(parse_or_repair(cut))

    assert repaired["summary"] == "ok" and [i["line"] for i in repaired["issues"]] == [3]  # the cut-off item is dropped, not guessed


def test_an_answer_cut_off_between_items_keeps_the_complete_ones():
    cut = GOOD[: GOOD.index(OTHER) - 2]  # ends right after the first issue's comma

    assert json.loads(parse_or_repair(cut))["issues"][0]["line"] == 3


def test_brackets_and_commas_inside_strings_are_left_alone():
    assert json.loads(parse_or_repair('{"summary": "a } or ] or , in text", "issues": [],}'))["summary"] == "a } or ] or , in text"
    assert json.loads(parse_or_repair('{"summary": "say \\"}\\" here", "issues": [],}'))["summary"] == 'say "}" here'


def test_text_that_cannot_be_mended_comes_back_unchanged():
    for hopeless in ["I cannot help with that.", "", "{unquoted: key,}", "not json at all {{{", '{"a" "b"}']:
        result = parse_or_repair(hopeless)
        assert result == hopeless
        with pytest.raises(ValueError):
            json.loads(result)


def test_repair_only_drops_or_requotes_and_cannot_invent_content():
    broken = f'{{"summary": "ok", "issues": [{ISSUE}], {OTHER}]}}'

    assert json.loads(parse_or_repair(broken)) == json.loads(GOOD)


# ---------------------------------------------------------------- through the real client


def client_answering(*contents: str):
    """An instructor client whose HTTP layer returns each content in turn (the last one repeats)."""
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        content = contents[min(len(calls), len(contents)) - 1]
        body = {
            "id": "x", "object": "chat.completion", "created": 0, "model": "m",
            "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": content}}],
        }
        return httpx.Response(200, json=body)

    http = httpx.Client(transport=httpx.MockTransport(handler))
    return build_client(OpenAI(base_url="http://test/v1", api_key="k", http_client=http)), calls


def ask(client, **extra):
    return client.chat.completions.create(
        model="m", response_model=ReviewResult, messages=[{"role": "user", "content": "review"}], **extra
    )


def test_a_malformed_answer_is_repaired_on_the_first_call_with_no_retry_spent():
    broken = GOOD.replace(f"{ISSUE}, {OTHER}", f"{ISSUE}}}, {OTHER}")
    client, calls = client_answering(broken)

    result = ask(client, max_retries=2)

    assert [issue.line for issue in result.issues] == [3, 9]
    assert len(calls) == 1  # a retry would have used another of the day's model requests


def test_a_valid_answer_passes_through_unchanged():
    client, calls = client_answering(GOOD)

    result = ask(client, max_retries=2)

    assert [issue.line for issue in result.issues] == [3, 9] and len(calls) == 1


def test_an_answer_that_cannot_be_repaired_still_fails_as_before_and_the_output_can_be_logged():
    client, calls = client_answering("I am unable to produce JSON for this.")

    with pytest.raises(Exception) as caught:
        ask(client, max_retries=2)

    assert len(calls) == 2  # the normal retry still happens
    assert raw_output(caught.value) == "I am unable to produce JSON for this."


def test_raw_output_is_cut_to_a_limit_and_absent_when_there_was_none():
    class Failed(Exception):
        last_completion = type("C", (), {"choices": [type("Ch", (), {"message": type("M", (), {"content": "x" * 50})()})()]})()

    assert raw_output(Failed(), limit=10) == "x" * 10 + "... [40 more characters]"
    assert raw_output(ValueError("no completion")) is None
