"""Who is calling. The frontend signs users in with Supabase Auth and sends the access token as
`Authorization: Bearer <token>`; Supabase confirms the token and tells us whose it is."""

from __future__ import annotations

import logging
import re

from fastapi import Depends, Header, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import GUEST_REVIEW_LIMIT
from app.db import usage as usage_db
from app.db.client import get_supabase

logger = logging.getLogger(__name__)

# auto_error=False so a missing header reaches us and can mean "anonymous" on routes that allow it.
_bearer = HTTPBearer(auto_error=False)

_UNAUTHORIZED = HTTPException(
    status_code=401,
    detail="Sign in to continue.",
    headers={"WWW-Authenticate": "Bearer"},
)

CAP_REACHED_MESSAGE = "You've used all your free analyses. Sign in to keep analyzing code."

_CAP_REACHED = HTTPException(status_code=403, detail=CAP_REACHED_MESSAGE)

# The frontend always sends a crypto.randomUUID()-shaped id; anything else (wrong shape, absurdly
# long) is treated as malformed rather than trusted as a lookup key.
_DEVICE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,128}$")


def verify_token(token: str) -> str | None:
    """The user id the token belongs to, or None when it is invalid, expired or revoked.

    Asking Supabase (rather than checking the signature here) means a signed-out or deleted
    user's token stops working immediately, at the cost of one request per call.
    """
    client = get_supabase()
    if client is None:
        return None
    try:
        response = client.auth.get_user(token)
    except Exception:
        logger.info("Rejected an access token", exc_info=True)
        return None
    user = getattr(response, "user", None)
    return str(user.id) if user and user.id else None


def optional_user(credentials: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> str | None:
    """None for a request with no token (anonymous). A token that does not check out is a 401, not
    anonymous, so an expired session is told to sign in again instead of silently losing its history."""
    if credentials is None:
        return None
    user_id = verify_token(credentials.credentials)
    if user_id is None:
        raise _UNAUTHORIZED
    return user_id


def current_user(user_id: str | None = Depends(optional_user)) -> str:
    """For routes that need a signed-in user."""
    if user_id is None:
        raise _UNAUTHORIZED
    return user_id


def valid_device_id(
    device_id: str | None = Header(default=None, alias="X-Device-Id"),
) -> str | None:
    """The caller's device id when it looks like a real one, else None."""
    return device_id if device_id and _DEVICE_ID_PATTERN.fullmatch(device_id) else None


def enforce_guest_limit(
    request: Request,
    user_id: str | None = Depends(optional_user),
    device_id: str | None = Header(default=None, alias="X-Device-Id"),
) -> str | None:
    """Guest/limited-access mode: lets signed-in callers through unlimited. An anonymous caller is
    refused once their device (`X-Device-Id`) has reached `GUEST_REVIEW_LIMIT` lifetime reviews.
    Returns the device id (so the caller can record usage after a successful review), or None when
    there's nothing to cap: a signed-in caller, an anonymous one with no device id, or one whose
    device id doesn't look like a real id (the frontend always sends a well-formed one; a caller
    that omits it or sends garbage — e.g. a script hitting the API directly — is let through
    uncapped rather than rejected, matching this codebase's best-effort enforcement elsewhere)."""
    if user_id is not None or not device_id or not _DEVICE_ID_PATTERN.fullmatch(device_id):
        return None
    count = usage_db.get_usage_count(device_id)
    if count >= GUEST_REVIEW_LIMIT:
        raise _CAP_REACHED
    # Stashed so the route can pass it to `record_usage` after a successful review without a second read.
    request.state.guest_usage_count = count
    return device_id
