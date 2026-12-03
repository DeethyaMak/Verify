from types import SimpleNamespace

import pytest

import app.llm.client as llm_client
from app.config import LLM_MAX_ATTEMPTS, LLM_TIMEOUT_SECONDS, parse_reasoning_effort
from app.llm.schemas import ProjectPassResult, ReviewDraft, ReviewResult
from app.pipeline import ProjectFile, review_code, review_project


@pytest.mark.parametrize("raw, expected", [
    (None, None), ("", None), ("  ", None), ("default", None), ("DEFAULT", None),
    ("low", "low"), (" None ", "none"), ("HIGH", "high"), ("minimal", "minimal"), ("medium", "medium"),
])
def test_the_reasoning_setting_is_parsed_forgivingly(raw, expected):
    assert parse_reasoning_effort(raw) == expected


@pytest.mark.parametrize("raw", ["fast", "max", "off", "0"])
def test_an_unknown_reasoning_setting_is_rejected_with_the_allowed_values(raw):
    with pytest.raises(ValueError, match="none, minimal, low, medium, high"):
        parse_reasoning_effort(raw)


def test_unset_sends_no_reasoning_control_at_all(monkeypatch):
    monkeypatch.setattr(llm_client, "LLM_REASONING_EFFORT", None)

    assert llm_client.llm_request_options() == {"timeout": LLM_TIMEOUT_SECONDS, "max_retries": LLM_MAX_ATTEMPTS}


def test_none_turns_thinking_off_and_other_levels_set_the_effort(monkeypatch):
    monkeypatch.setattr(llm_client, "LLM_REASONING_EFFORT", "none")
    assert llm_client.llm_request_options()["extra_body"] == {"reasoning": {"enabled": False}}

    monkeypatch.setattr(llm_client, "LLM_REASONING_EFFORT", "low")
    options = llm_client.llm_request_options()
    assert options["extra_body"] == {"reasoning": {"effort": "low"}} and options["timeout"] == LLM_TIMEOUT_SECONDS


class FakeClient:
    def __init__(self):
        self.calls = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        self.calls.append(kwargs)
        if kwargs["response_model"] is ProjectPassResult:
            return ProjectPassResult(summary="s", issues=[])
        return ReviewResult(issues=[], summary="ok")


@pytest.fixture
def client(monkeypatch):
    fake = FakeClient()
    monkeypatch.setattr("app.pipeline.get_client", lambda: fake)
    return fake


def test_the_setting_reaches_a_single_file_review(client, monkeypatch):
    monkeypatch.setattr(llm_client, "LLM_REASONING_EFFORT", "low")

    review_code("x = 1\n", "python")

    assert client.calls[0]["extra_body"] == {"reasoning": {"effort": "low"}}
    assert client.calls[0]["timeout"] == LLM_TIMEOUT_SECONDS


def test_the_setting_reaches_every_call_of_a_project_review_including_the_project_pass(client, monkeypatch):
    monkeypatch.setattr(llm_client, "LLM_REASONING_EFFORT", "none")
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", True)

    review_project([ProjectFile("a.py", "import b\n"), ProjectFile("b.py", "x = 1\n")])

    assert len(client.calls) == 3  # two file reviews and the project pass
    assert all(call["extra_body"] == {"reasoning": {"enabled": False}} for call in client.calls)
    assert {call["response_model"] for call in client.calls} == {ReviewDraft, ProjectPassResult}


def test_nothing_extra_is_sent_when_the_setting_is_unset(client, monkeypatch):
    monkeypatch.setattr(llm_client, "LLM_REASONING_EFFORT", None)
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", True)

    review_project([ProjectFile("a.py", "import b\n"), ProjectFile("b.py", "x = 1\n")])

    assert all("extra_body" not in call for call in client.calls)
