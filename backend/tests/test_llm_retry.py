import json

import httpx
import instructor
import pytest
from instructor.retry import InstructorRetryException
from openai import OpenAI

import app.llm.client as llm_client
from app.config import parse_max_attempts
from app.llm.schemas import ReviewResult
from app.pipeline import review_code

VALID = json.dumps({"issues": [], "summary": "Looks fine."})
MALFORMED = '{"issues": [{"line": 1, "category": "logic",, "severity": "info"}], "summary": "cut off'


def fake_model(*answers):
    """A real instructor client talking to a pretend OpenRouter that gives `answers` in order."""
    requests = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(json.loads(request.content))
        content = answers[min(len(requests), len(answers)) - 1]
        return httpx.Response(
            200,
            json={
                "id": "x", "object": "chat.completion", "created": 0, "model": "m",
                "choices": [{"index": 0, "message": {"role": "assistant", "content": content}, "finish_reason": "stop"}],
                "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
            },
        )

    http = httpx.Client(transport=httpx.MockTransport(handler))
    client = instructor.from_openai(
        OpenAI(base_url="https://model.test/v1", api_key="x", http_client=http), mode=instructor.Mode.JSON
    )
    return client, requests


@pytest.mark.parametrize("raw, expected", [(None, 2), ("", 2), ("  ", 2), ("1", 1), (" 3 ", 3), ("5", 5)])
def test_attempts_are_parsed_with_a_default_of_one_retry(raw, expected):
    assert parse_max_attempts(raw) == expected


@pytest.mark.parametrize("raw", ["0", "6", "-1", "two", "1.5"])
def test_invalid_attempt_counts_are_rejected_at_startup(raw):
    with pytest.raises(ValueError, match="LLM_MAX_ATTEMPTS"):
        parse_max_attempts(raw)


def test_a_malformed_answer_is_retried_and_the_second_answer_is_used(monkeypatch):
    client, requests = fake_model(MALFORMED, VALID)
    monkeypatch.setattr(llm_client, "LLM_MAX_ATTEMPTS", 2)
    monkeypatch.setattr("app.pipeline.get_client", lambda: client)

    result = review_code("x = 1\n", "python")

    assert isinstance(result, ReviewResult) and result.summary == "Looks fine."
    assert len(requests) == 2
    # The retry shows the model its own invalid answer so it can correct it.
    assert len(requests[1]["messages"]) > len(requests[0]["messages"])
    assert "cut off" in json.dumps(requests[1]["messages"])


def test_with_one_attempt_a_malformed_answer_fails_without_retrying(monkeypatch):
    client, requests = fake_model(MALFORMED, VALID)
    monkeypatch.setattr(llm_client, "LLM_MAX_ATTEMPTS", 1)
    monkeypatch.setattr("app.pipeline.get_client", lambda: client)

    with pytest.raises(InstructorRetryException):
        review_code("x = 1\n", "python")

    assert len(requests) == 1


def test_it_gives_up_after_the_configured_attempts(monkeypatch):
    client, requests = fake_model(MALFORMED)  # always malformed
    monkeypatch.setattr(llm_client, "LLM_MAX_ATTEMPTS", 3)
    monkeypatch.setattr("app.pipeline.get_client", lambda: client)

    with pytest.raises(InstructorRetryException):
        review_code("x = 1\n", "python")

    assert len(requests) == 3


def test_a_valid_first_answer_costs_exactly_one_request(monkeypatch):
    client, requests = fake_model(VALID)
    monkeypatch.setattr(llm_client, "LLM_MAX_ATTEMPTS", 2)
    monkeypatch.setattr("app.pipeline.get_client", lambda: client)

    review_code("x = 1\n", "python")

    assert len(requests) == 1


def test_the_reasoning_switch_is_really_sent_in_the_http_request_body(monkeypatch):
    client, requests = fake_model(VALID)
    monkeypatch.setattr(llm_client, "LLM_REASONING_EFFORT", "none")
    monkeypatch.setattr("app.pipeline.get_client", lambda: client)

    review_code("x = 1\n", "python")

    assert requests[0]["reasoning"] == {"enabled": False}

    client, requests = fake_model(VALID)
    monkeypatch.setattr(llm_client, "LLM_REASONING_EFFORT", None)
    monkeypatch.setattr("app.pipeline.get_client", lambda: client)
    review_code("x = 1\n", "python")
    assert "reasoning" not in requests[0]


def test_a_retried_file_review_inside_a_project_still_succeeds(monkeypatch):
    from app.pipeline import ProjectFile, review_project

    client, requests = fake_model(MALFORMED, VALID)  # the first call fails once; later calls reuse VALID
    monkeypatch.setattr(llm_client, "LLM_MAX_ATTEMPTS", 2)
    monkeypatch.setattr("app.pipeline.get_client", lambda: client)
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", False)
    monkeypatch.setattr("app.pipeline.REVIEW_WORKERS", 1)  # deterministic order for the fake

    result = review_project([ProjectFile("a.py", "x = 1\n")])

    assert [f.status for f in result.files] == ["ok"] and len(requests) == 2
