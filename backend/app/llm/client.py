from datetime import datetime, timezone

import instructor
from openai import OpenAI, RateLimitError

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


def refusal_reason(exc: BaseException) -> str | None:
    """A sentence for the user when the model provider refused for rate-limit reasons, else None.

    OpenRouter's free models allow a fixed number of requests per day for the whole API key, so when it is used
    up every review and fix fails until the reset. Saying so is more useful than a generic failure."""
    seen: set[int] = set()
    while exc is not None and id(exc) not in seen:
        seen.add(id(exc))
        if isinstance(exc, RateLimitError):
            body = exc.body if isinstance(exc.body, dict) else {}
            metadata = body.get("metadata") if isinstance(body.get("metadata"), dict) else {}
            daily = "daily" in str(metadata.get("limit_source", "")) or "per-day" in str(body.get("message", ""))
            if not daily:
                return "The model is receiving too many requests right now. Wait a minute and try again."
            return f"The model's daily limit is used up, so reviews and fixes are paused{_reset_note(metadata)}."
        exc = exc.__cause__ or exc.__context__
    return None


def _reset_note(metadata: dict) -> str:
    headers = metadata.get("headers") if isinstance(metadata.get("headers"), dict) else {}
    try:
        reset = datetime.fromtimestamp(int(headers["X-RateLimit-Reset"]) / 1000, tz=timezone.utc)
    except (KeyError, TypeError, ValueError, OverflowError, OSError):
        return ". Try again tomorrow"
    return f" until {reset:%H:%M} UTC on {reset:%d %b}"
