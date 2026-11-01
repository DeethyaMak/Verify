"""Who is calling. The frontend signs users in with Supabase Auth and sends the access token as
`Authorization: Bearer <token>`; Supabase confirms the token and tells us whose it is."""

from __future__ import annotations

import logging

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.db.client import get_supabase

logger = logging.getLogger(__name__)

# auto_error=False so a missing header reaches us and can mean "anonymous" on routes that allow it.
_bearer = HTTPBearer(auto_error=False)

_UNAUTHORIZED = HTTPException(
    status_code=401,
    detail="Sign in to continue.",
    headers={"WWW-Authenticate": "Bearer"},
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
