"""The backend for browser tests: the real FastAPI app, with local stand-ins for the two hosted services.

- Supabase: the database is the in-memory fake the unit tests use; sign-in is a small copy of the Auth endpoints
  the browser calls. Accounts and data disappear when the process stops.
- OpenRouter: a local endpoint that answers like the chat API. The app's real model client, JSON repair and
  validation all run against it. Its findings follow fixed rules, so tests get the same answer every time.

Two servers start: the app on E2E_API_PORT and the stand-ins on E2E_SERVICES_PORT. Nothing here reads a real key
or contacts a real service. Started by frontend/playwright.config.ts; never use it for anything but tests.
"""

from __future__ import annotations

import ast
import asyncio
import base64
import json
import os
import re
import sys
import time
import uuid
from pathlib import Path
from types import SimpleNamespace

BACKEND = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(BACKEND), str(BACKEND / "tests")]

API_PORT = int(os.environ.get("E2E_API_PORT", "8223"))
SERVICES_PORT = int(os.environ.get("E2E_SERVICES_PORT", "8224"))
APP_ORIGIN = os.environ.get("E2E_APP_ORIGIN", "http://127.0.0.1:5273")
GUEST_LIMIT = 2

# Assigned, not defaulted: these must win over a developer's shell and backend/.env (load_dotenv keeps them).
os.environ.update(
    {
        "OPENROUTER_API_KEY": "e2e-not-a-real-key",
        "MODEL_NAME": "e2e/test-model",
        "SUPABASE_URL": "",
        "SUPABASE_SERVICE_ROLE_KEY": "",
        "SUPABASE_ANON_KEY": "",
        "SAVE_ANALYSES": "true",
        "STORE_SOURCE_TEXT": "false",
        "CORS_ORIGINS": APP_ORIGIN,
        "GUEST_REVIEW_LIMIT": str(GUEST_LIMIT),
        "ENABLE_PROJECT_PASS": "true",
        "LLM_REASONING_EFFORT": "",
        "LLM_MAX_ATTEMPTS": "1",
        "LLM_TIMEOUT_SECONDS": "20",
    }
)

import uvicorn  # noqa: E402
from fastapi import FastAPI, Header, Request, Response  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402
from openai import OpenAI  # noqa: E402

from fake_supabase import FakeSupabase, Query  # noqa: E402


# ---------------------------------------------------------------- Supabase stand-in


class _Query(Query):
    def upsert(self, data, on_conflict=None):
        # The real table's primary key; the unit tests' fake needs it spelled out.
        return super().upsert(data, on_conflict or ("device_id" if self.name == "device_usage" else "id"))


class E2ESupabase(FakeSupabase):
    def __init__(self):
        super().__init__()
        self.users: dict[str, dict] = {}  # email -> {"password", "user"}
        self.tokens: dict[str, str] = {}  # access token -> email
        self.auth = SimpleNamespace(get_user=self._get_user)

    def table(self, name: str) -> Query:
        self.tables.setdefault(name, [])
        return _Query(self, name)

    def _get_user(self, token: str):
        email = self.tokens.get(token)
        if email is None:
            raise ValueError("invalid token")
        return SimpleNamespace(user=SimpleNamespace(id=self.users[email]["user"]["id"]))

    def add_user(self, email: str, password: str) -> dict:
        user = {
            "id": str(uuid.uuid4()),
            "aud": "authenticated",
            "role": "authenticated",
            "email": email,
            "app_metadata": {"provider": "email"},
            "user_metadata": {},
            "created_at": "2026-01-01T00:00:00+00:00",
        }
        self.users[email] = {"password": password, "user": user}
        return user

    def session(self, email: str) -> dict:
        user = self.users[email]["user"]
        expires_at = int(time.time()) + 3600

        def part(value: dict) -> str:
            return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")

        token = f"{part({'alg': 'HS256', 'typ': 'JWT'})}.{part({'sub': user['id'], 'exp': expires_at})}.{uuid.uuid4().hex}"
        self.tokens[token] = email
        return {
            "access_token": token,
            "token_type": "bearer",
            "expires_in": 3600,
            "expires_at": expires_at,
            "refresh_token": uuid.uuid4().hex,
            "user": user,
        }


database = E2ESupabase()

# Patched before the app is imported: its modules take `get_supabase` by name when they load.
import app.db.client  # noqa: E402

app.db.client.get_supabase = lambda: database

import app.llm.client as llm_client  # noqa: E402
from main import app as api  # noqa: E402

llm_client._client = llm_client.build_client(
    OpenAI(base_url=f"http://127.0.0.1:{SERVICES_PORT}/llm/v1", api_key="e2e-not-a-real-key", max_retries=0)
)

services = FastAPI(title="Verify end-to-end stand-ins")
services.add_middleware(CORSMiddleware, allow_origins=[APP_ORIGIN], allow_methods=["*"], allow_headers=["*"])


@services.get("/health")
def health():
    return {"status": "ok"}


def _auth_error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"code": status, "error_code": code, "msg": message})


def _signed_in_email(authorization: str | None) -> str | None:
    return database.tokens.get((authorization or "").removeprefix("Bearer "))


@services.post("/auth/v1/token")
async def token(request: Request):
    body = await request.json()
    account = database.users.get(body.get("email", ""))
    if account is None or account["password"] != body.get("password"):
        return _auth_error(400, "invalid_credentials", "Invalid login credentials")
    return database.session(body["email"])


@services.post("/auth/v1/signup")
async def signup(request: Request):
    body = await request.json()
    email = body.get("email", "")
    if email in database.users:
        return _auth_error(422, "user_already_exists", "User already registered")
    user = database.add_user(email, body.get("password", ""))
    # An address starting "confirm-" behaves like a project with email confirmation on: a user, no session.
    return user if email.startswith("confirm-") else database.session(email)


@services.get("/auth/v1/user")
def get_user(authorization: str | None = Header(default=None)):
    email = _signed_in_email(authorization)
    return database.users[email]["user"] if email else _auth_error(401, "bad_jwt", "Invalid token")


@services.put("/auth/v1/user")
async def update_user(request: Request, authorization: str | None = Header(default=None)):
    email = _signed_in_email(authorization)
    if email is None:
        return _auth_error(401, "bad_jwt", "Invalid token")
    user = database.users[email]["user"]
    user["user_metadata"].update((await request.json()).get("data") or {})
    return user


@services.post("/auth/v1/logout")
def logout(authorization: str | None = Header(default=None)):
    database.tokens.pop((authorization or "").removeprefix("Bearer "), None)
    return Response(status_code=204)


# ---------------------------------------------------------------- OpenRouter stand-in

llm_calls: list[dict] = []
_NUMBERED_LINE = re.compile(r"^\s*(\d+) \| (.*)$")


def _source_lines(prompt: str) -> list[tuple[int, str]]:
    code = prompt.split("\nSource code:\n", 1)[-1]
    return [(int(m.group(1)), m.group(2)) for m in map(_NUMBERED_LINE.match, code.splitlines()) if m]


def _review(prompt: str) -> dict:
    issues = []
    for number, text in _source_lines(prompt):
        if "eval(" in text:
            issues.append(
                {"line": number, "category": "security", "severity": "error",
                 "message": "Calling eval on user input allows code injection.",
                 "suggestion": "Parse the value with int() instead of evaluating it."}
            )
        if "SELECT" in text and "+" in text:
            issues.append(
                {"line": number, "category": "security", "severity": "error",
                 "message": "SQL injection: the query is built by string concatenation.",
                 "suggestion": "Use a parameterized query."}
            )
        if "TODO" in text:
            issues.append(
                {"line": number, "category": "style", "severity": "info",
                 "message": "A TODO comment marks unfinished work.", "suggestion": None}
            )
    summary = f"The test model found {len(issues)} issue(s)." if issues else "The test model found no problems."
    return {"issues": issues, "summary": summary}


def _fix(prompt: str) -> dict:
    quoted = re.search(r"^Text of line \d+: (.+)$", prompt, re.MULTILINE)
    line = ast.literal_eval(quoted.group(1)) if quoted else ""
    if "eval(" not in line:
        return {"can_fix": False, "reason": "The test model only fixes eval calls."}
    return {"can_fix": True, "original": line, "replacement": line.replace("eval(", "int("),
            "explanation": "Parses the number without running it as code."}


def _project(prompt: str) -> dict:
    paths = re.findall(r"^- (\S+) \((?:python|javascript|typescript|java|cpp|sql)\);", prompt, re.MULTILINE)
    issues = []
    if len(paths) >= 2:
        issues.append({"severity": "info", "category": "consistency",
                       "message": "The test model notes that error handling differs between these files.",
                       "suggestion": None, "files": paths[:2]})
    return {"summary": "Test model project summary.", "issues": issues}


@services.post("/llm/v1/chat/completions")
async def chat_completions(request: Request):
    body = await request.json()
    system = next(m["content"] for m in body["messages"] if m["role"] == "system")
    prompt = next(m["content"] for m in body["messages"] if m["role"] == "user")
    llm_calls.append({"model": body.get("model"), "system": system, "prompt": prompt})

    if "E2E_MODEL_FAILURE" in prompt:
        return JSONResponse(status_code=400, content={"error": {"message": "The test model was told to fail."}})
    if "E2E_SLOW_MODEL" in prompt:
        await asyncio.sleep(4)

    if system.startswith("You fix one reported problem"):
        answer = _fix(prompt)
    elif "\nSource code:\n" in prompt:
        answer = _review(prompt)
    else:
        answer = _project(prompt)
    content = json.dumps(answer)
    if "E2E_BROKEN_JSON" in prompt:  # a trailing comma, which the app is meant to repair
        content = content[:-1] + ",}"

    return {
        "id": f"chatcmpl-{uuid.uuid4().hex}",
        "object": "chat.completion",
        "created": int(time.time()),
        "model": body.get("model"),
        "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": content}}],
        "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2},
    }


# ---------------------------------------------------------------- test controls


@services.post("/e2e/users")
async def create_user(request: Request):
    body = await request.json()
    database.add_user(body["email"], body["password"])
    return {"id": database.users[body["email"]]["user"]["id"]}


@services.get("/e2e/llm-calls")
def calls_containing(marker: str):
    return [call for call in llm_calls if marker in call["prompt"] or marker in call["system"]]


async def main() -> None:
    servers = [
        uvicorn.Server(uvicorn.Config(target, host="127.0.0.1", port=port, log_level="warning"))
        for target, port in ((services, SERVICES_PORT), (api, API_PORT))
    ]
    await asyncio.gather(*(server.serve() for server in servers))


if __name__ == "__main__":
    asyncio.run(main())
