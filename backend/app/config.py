import os
from urllib.parse import urlparse

from dotenv import load_dotenv

load_dotenv()

OPENROUTER_API_KEY = os.environ["OPENROUTER_API_KEY"]
MODEL_NAME = os.environ.get("MODEL_NAME", "openai/gpt-4o-mini")
CORS_ORIGINS = os.environ.get(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
).split(",")

MAX_PROJECT_FILES = int(os.environ.get("MAX_PROJECT_FILES", "10"))
MAX_PROJECT_BYTES = int(os.environ.get("MAX_PROJECT_BYTES", str(1024 * 1024)))
REVIEW_WORKERS = int(os.environ.get("REVIEW_WORKERS", "3"))

# Guest/limited-access mode: anonymous devices (identified by the `X-Device-Id` header) are capped
# at this many lifetime reviews before they must sign in. Signed-in users are never capped.
GUEST_REVIEW_LIMIT = int(os.environ.get("GUEST_REVIEW_LIMIT", "10"))

# Cross-file analysis
MAX_CONTEXT_CHARS = int(os.environ.get("MAX_CONTEXT_CHARS", "12000"))  # related-file context per review
MAX_RELATED_FILES = int(os.environ.get("MAX_RELATED_FILES", "5"))
ENABLE_PROJECT_PASS = os.environ.get("ENABLE_PROJECT_PASS", "true").lower() in ("1", "true", "yes")
LLM_TIMEOUT_SECONDS = float(os.environ.get("LLM_TIMEOUT_SECONDS", "120"))


def _env_bool(name: str, default: bool) -> bool:
    value = os.environ.get(name)
    return default if value is None else value.strip().lower() in ("1", "true", "yes")


def normalize_supabase_url(raw: str | None) -> str | None:
    """The project root, e.g. https://<ref>.supabase.co. A pasted REST URL (.../rest/v1/) also works."""
    if not raw:
        return None
    parsed = urlparse(raw.strip())
    return f"{parsed.scheme}://{parsed.netloc}" if parsed.scheme and parsed.netloc else None


# Saving analyses to Supabase. Use the service role key on the server; the anon key only works if the
# tables allow public writes. Saving is skipped (never an error) when no URL or key is configured.
SUPABASE_URL = normalize_supabase_url(os.environ.get("SUPABASE_URL"))
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("SUPABASE_ANON_KEY")
SAVE_ANALYSES = _env_bool("SAVE_ANALYSES", True)
STORE_SOURCE_TEXT = _env_bool("STORE_SOURCE_TEXT", False)  # off: only a hash of each file is stored

_REASONING_EFFORTS = ("none", "minimal", "low", "medium", "high")


def parse_reasoning_effort(raw: str | None) -> str | None:
    """How much the model may "think" before answering. None leaves the model's own default alone."""
    value = (raw or "").strip().lower()
    if value in ("", "default"):
        return None
    if value not in _REASONING_EFFORTS:
        raise ValueError(
            f"LLM_REASONING_EFFORT must be one of {', '.join(_REASONING_EFFORTS)} (or unset), got {raw!r}"
        )
    return value


# Reasoning models spend most of their time (and tokens) thinking, which dominates review latency.
# Unset keeps the model's default; `none` turns thinking off; `low` is a middle ground.
LLM_REASONING_EFFORT = parse_reasoning_effort(os.environ.get("LLM_REASONING_EFFORT"))


def parse_max_attempts(raw: str | None) -> int:
    """How many times a model call may be tried when its answer is not valid JSON for the expected shape."""
    value = (raw or "").strip()
    if not value:
        return 2
    try:
        attempts = int(value)
    except ValueError:
        raise ValueError(f"LLM_MAX_ATTEMPTS must be a whole number from 1 to 5, got {raw!r}") from None
    if not 1 <= attempts <= 5:
        raise ValueError(f"LLM_MAX_ATTEMPTS must be a whole number from 1 to 5, got {raw!r}")
    return attempts


# 2 = one automatic retry. The retry sends the model its own invalid answer and the validation error.
LLM_MAX_ATTEMPTS = parse_max_attempts(os.environ.get("LLM_MAX_ATTEMPTS"))


def _env_int(name: str, default: int, minimum: int = 1) -> int:
    raw = os.environ.get(name)
    if raw is None or not raw.strip():
        return default
    try:
        value = int(raw.strip())
    except ValueError:
        raise ValueError(f"{name} must be a whole number of at least {minimum}, got {raw!r}") from None
    if value < minimum:
        raise ValueError(f"{name} must be a whole number of at least {minimum}, got {raw!r}")
    return value


# Fewer, better-founded findings read better. These limits are enforced in code on what the model returns;
# the prompts deliberately do not state a number, because a model tends to fill whatever number it is given.
MAX_ISSUES_PER_FILE = _env_int("MAX_ISSUES_PER_FILE", 6)
MAX_INFO_PER_FILE = _env_int("MAX_INFO_PER_FILE", 2, minimum=0)  # low-priority suggestions kept per file
MAX_PROJECT_ISSUES = _env_int("MAX_PROJECT_ISSUES", 5)

# Analysis jobs (reviews run in the background, with progress and cancelling). Kept in memory by one process.
JOB_WORKERS = _env_int("JOB_WORKERS", 2)  # analyses running at once; the rest wait as "queued"
MAX_ACTIVE_JOBS_PER_OWNER = _env_int("MAX_ACTIVE_JOBS_PER_OWNER", 2)  # queued or running, per user or guest device
MAX_PENDING_JOBS = _env_int("MAX_PENDING_JOBS", 20)  # queued or running, for everyone together
JOB_TTL_SECONDS = _env_int("JOB_TTL_SECONDS", 3600)  # how long a finished job and its results can be read
MAX_STORED_JOBS = _env_int("MAX_STORED_JOBS", 200)

# The user's own documents (coding standards, rubrics) that a review can be judged against.
MAX_DOCUMENTS = _env_int("MAX_DOCUMENTS", 25)  # stored per user
MAX_DOCUMENT_BYTES = _env_int("MAX_DOCUMENT_BYTES", 5 * 1024 * 1024)  # an uploaded file
MAX_DOCUMENT_CHARS = _env_int("MAX_DOCUMENT_CHARS", 100_000)  # the text kept from it
MAX_DOCUMENTS_PER_REVIEW = _env_int("MAX_DOCUMENTS_PER_REVIEW", 5)
# Selected documents share this many characters in every model call (about a quarter as many tokens), so a long
# rulebook is trimmed rather than making each call slow or too big. The result says when something was trimmed.
REFERENCE_CHAR_BUDGET = _env_int("REFERENCE_CHAR_BUDGET", 16_000, minimum=1000)
