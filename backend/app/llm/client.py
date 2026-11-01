import instructor
from openai import OpenAI

from app.config import LLM_MAX_ATTEMPTS, LLM_REASONING_EFFORT, LLM_TIMEOUT_SECONDS, OPENROUTER_API_KEY

_client = instructor.from_openai(
    OpenAI(base_url="https://openrouter.ai/api/v1", api_key=OPENROUTER_API_KEY),
    mode=instructor.Mode.JSON,
)


def get_client() -> instructor.Instructor:
    return _client


def llm_request_options() -> dict:
    """Settings every model call shares: timeout, retries on an invalid answer, and reasoning control."""
    options: dict = {"timeout": LLM_TIMEOUT_SECONDS, "max_retries": LLM_MAX_ATTEMPTS}
    if LLM_REASONING_EFFORT == "none":
        options["extra_body"] = {"reasoning": {"enabled": False}}
    elif LLM_REASONING_EFFORT:
        options["extra_body"] = {"reasoning": {"effort": LLM_REASONING_EFFORT}}
    return options
