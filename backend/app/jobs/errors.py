"""Failures the analysis-job routes report. They are StoreErrors so the handler in main.py turns each into
`{"detail": ..., "code": ...}` with its status."""

from app.db.errors import Conflict, Invalid, StoreError


class DeviceIdRequired(Invalid):
    code = "device_id_required"


class GuestLimitReached(StoreError):
    status_code = 403
    code = "guest_limit_reached"


class TooManyActive(StoreError):
    status_code = 429
    code = "too_many_active_analyses"


class ServerBusy(StoreError):
    status_code = 503
    code = "server_busy"


class NotCancellable(Conflict):
    """It already completed or failed."""

    code = "analysis_not_cancellable"


class Finishing(Conflict):
    """The review is done and is being saved; it is too late to stop it."""

    code = "analysis_finishing"


class ResultNotReady(Conflict):
    code = "analysis_not_ready"


class ResultCancelled(Conflict):
    code = "analysis_cancelled"


class ResultFailed(Conflict):
    code = "analysis_failed"
