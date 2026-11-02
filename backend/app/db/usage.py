"""Tracks how many reviews each anonymous device has used, to enforce the guest cap. Best effort,
like `app/db/repository.py`: never raises, and skips enforcement (treats usage as unlimited) when
Supabase isn't configured.

Known limitation: counting is select-then-upsert, not an atomic increment, so concurrent requests
from the same device could under-count by a request or two. Acceptable for a soft usage cap."""

from __future__ import annotations

import logging

from app.db.client import get_supabase

logger = logging.getLogger(__name__)

TABLE = "device_usage"


def get_usage_count(device_id: str) -> int:
    """Reviews already recorded for this device. 0 when unknown or Supabase isn't configured."""
    client = get_supabase()
    if client is None:
        return 0
    try:
        response = client.table(TABLE).select("review_count").eq("device_id", device_id).execute()
        rows = response.data or []
        return rows[0]["review_count"] if rows else 0
    except Exception:
        logger.exception("Reading anonymous usage failed")
        return 0


def record_usage(device_id: str, count: int | None = None) -> None:
    """Increments this device's recorded review count by one. A no-op when Supabase isn't configured.

    Pass `count` when the caller already read it moments ago (e.g. `enforce_guest_limit` reads it to
    check the cap) to skip a redundant lookup here; otherwise it is fetched fresh."""
    client = get_supabase()
    if client is None:
        return
    try:
        current = count if count is not None else get_usage_count(device_id)
        client.table(TABLE).upsert({"device_id": device_id, "review_count": current + 1}).execute()
    except Exception:
        logger.exception("Recording anonymous usage failed")
