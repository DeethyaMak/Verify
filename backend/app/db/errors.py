"""Failures the stored-data routes report. One handler in main.py turns them into HTTP responses."""


class StoreError(Exception):
    status_code = 500

    def __init__(self, detail: str):
        super().__init__(detail)
        self.detail = detail


class NotFound(StoreError):
    """Also used for someone else's data, so ids cannot be probed."""

    status_code = 404


class Conflict(StoreError):
    status_code = 409


class Invalid(StoreError):
    status_code = 400


class FixRejected(StoreError):
    """A fix that cannot be applied automatically (its code is gone, ambiguous, or would break the file)."""

    status_code = 422


class TooLarge(StoreError):
    status_code = 413


class Unavailable(StoreError):
    status_code = 503
