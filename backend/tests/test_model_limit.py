import httpx
import pytest
from openai import RateLimitError

from app.fixes.model_fix import model_fix
from app.llm.client import refusal_reason
from app.pipeline import ProjectFile, review_project

DAILY = {
    "message": "Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free model requests per day",
    "code": 429,
    "metadata": {
        "headers": {"X-RateLimit-Limit": "50", "X-RateLimit-Remaining": "0", "X-RateLimit-Reset": "1794787200000"},
        "limit_source": "openrouter_free_tier_daily",
    },
}


def rate_limit(body):
    request = httpx.Request("POST", "https://openrouter.ai/api/v1/chat/completions")
    return RateLimitError("429", response=httpx.Response(429, request=request), body=body)


def test_daily_limit_says_when_it_resets():
    reason = refusal_reason(rate_limit(DAILY))

    assert "daily limit is used up" in reason
    assert "00:00 UTC on 16 Nov" in reason


def test_daily_limit_without_a_reset_time_still_explains():
    body = {"message": "Rate limit exceeded: free-models-per-day", "metadata": {"limit_source": "openrouter_free_tier_daily"}}

    assert refusal_reason(rate_limit(body)).endswith("Try again tomorrow.")


def test_per_minute_limit_is_a_different_message():
    reason = refusal_reason(rate_limit({"message": "Rate limit exceeded: free-models-per-min", "metadata": {}}))

    assert "too many requests" in reason and "daily" not in reason


def test_found_through_a_wrapped_exception():
    try:
        try:
            raise rate_limit(DAILY)
        except RateLimitError as inner:
            raise RuntimeError("wrapped") from inner
    except RuntimeError as outer:
        assert "daily limit" in refusal_reason(outer)


@pytest.mark.parametrize("exc", [RuntimeError("boom"), ValueError("x")])
def test_other_failures_are_not_called_rate_limits(exc):
    assert refusal_reason(exc) is None


def test_a_review_names_the_limit_instead_of_a_generic_failure(monkeypatch):
    def refuse(*args, **kwargs):
        raise rate_limit(DAILY)

    monkeypatch.setattr("app.pipeline._review_one", refuse)
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", False)

    result = review_project([ProjectFile("a.py", "x = 1\n")])

    assert result.files[0].status == "error"
    assert "daily limit is used up" in result.files[0].error


def test_automatic_checks_still_show_when_the_limit_is_hit(monkeypatch):
    def refuse(*args, **kwargs):
        raise rate_limit(DAILY)

    monkeypatch.setattr("app.pipeline._review_one", refuse)
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", False)

    result = review_project([ProjectFile("q.sql", "SELECT id FROM users WHERE deleted_at = NULL;\n")])
    review = result.files[0]

    assert review.status == "ok" and review.issues
    assert review.summary.startswith("The model's daily limit is used up")


def test_a_fix_names_the_limit(monkeypatch):
    def refuse(**kwargs):
        raise rate_limit(DAILY)

    monkeypatch.setattr("app.fixes.model_fix.ask_for_fix", refuse)

    result = model_fix(
        language="python", path="a.py", source="x = 1\n", line=1, category="naming", severity="info",
        message="Name is unclear", suggestion=None,
    )

    assert result.edit is None and "daily limit is used up" in result.reason
