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
