"""Who is calling. The frontend signs users in with Supabase Auth and sends the access token as
`Authorization: Bearer <token>`; Supabase confirms the token and tells us whose it is."""

from __future__ import annotations

import logging

from fastapi import Depends, Header, HTTPException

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

_CAP_REACHED = HTTPException(
    status_code=403,
    detail="You've used all your free analyses. Sign in to keep analyzing code.",
)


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


def enforce_guest_limit(
    user_id: str | None = Depends(optional_user),
    device_id: str | None = Header(default=None, alias="X-Device-Id"),
) -> str | None:
    """Guest/limited-access mode: lets signed-in callers through unlimited. An anonymous caller is
    refused once their device (`X-Device-Id`) has reached `GUEST_REVIEW_LIMIT` lifetime reviews.
    Returns the device id (so the caller can record usage after a successful review), or None when
    there's nothing to cap: a signed-in caller, or an anonymous one with no device id (the frontend
    always sends one; a caller that omits it — e.g. a script hitting the API directly — is let
    through uncapped rather than rejected, matching this codebase's best-effort enforcement elsewhere)."""
    if user_id is not None or not device_id:
        return None
    if usage_db.get_usage_count(device_id) >= GUEST_REVIEW_LIMIT:
        raise _CAP_REACHED
    return device_id
