"""Shared pieces for reading and writing a user's stored data."""

from __future__ import annotations

import uuid

from supabase import Client

from app.db.client import get_supabase
from app.db.errors import NotFound, Unavailable


def client() -> Client:
    db = get_supabase()
    if db is None:
        raise Unavailable("The database is not configured.")
    return db


def valid_id(value: str) -> str:
    """Ids are UUIDs; anything else cannot exist, so it is a plain not-found (and never reaches the database)."""
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise NotFound("Not found.") from None
