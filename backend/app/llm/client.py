from datetime import datetime, timezone

import instructor
from openai import OpenAI, RateLimitError

from app.config import LLM_MAX_ATTEMPTS, LLM_REASONING_EFFORT, LLM_TIMEOUT_SECONDS, OPENROUTER_API_KEY
from app.llm.json_cleanup import parse_or_repair

def build_client(openai_client: OpenAI) -> instructor.Instructor:
    """An instructor client whose answers have their JSON mended before they are parsed. A model sometimes writes
    one stray bracket or a trailing comma, and without this the whole file's review fails on it."""
    completions = openai_client.chat.completions
    create = completions.create

    def create_with_repair(*args, **kwargs):
        response = create(*args, **kwargs)
        for choice in getattr(response, "choices", None) or []:
            message = getattr(choice, "message", None)
            if message is not None and isinstance(message.content, str):
                message.content = parse_or_repair(message.content)
        return response

    completions.create = create_with_repair
    return instructor.from_openai(openai_client, mode=instructor.Mode.JSON)


_client = build_client(OpenAI(base_url="https://openrouter.ai/api/v1", api_key=OPENROUTER_API_KEY))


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


def raw_output(exc: BaseException, limit: int = 2000) -> str | None:
    """What the model actually wrote, from a failed call, for the log. Without it a malformed answer cannot be
    diagnosed, because the validation error only quotes a fragment."""
    seen: set[int] = set()
    while exc is not None and id(exc) not in seen:
        seen.add(id(exc))
        completion = getattr(exc, "last_completion", None)
        try:
            content = completion.choices[0].message.content
        except (AttributeError, IndexError, TypeError):
            content = None
        if isinstance(content, str):
            return content if len(content) <= limit else content[:limit] + f"... [{len(content) - limit} more characters]"
        exc = exc.__cause__ or exc.__context__
    return None
