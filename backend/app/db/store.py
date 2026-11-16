"""Shared pieces for reading and writing a user's stored data."""

from __future__ import annotations

import uuid
from typing import Any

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


def owned_project(user_id: str, project_id: str, columns: str = "*") -> dict[str, Any]:
    """The project row, or NotFound when it does not exist or belongs to someone else."""
    found = (
        client().table("projects").select(columns).eq("id", valid_id(project_id)).eq("user_id", user_id).limit(1).execute().data
    )
    if not found:
        raise NotFound("Project not found.")
    return found[0]
