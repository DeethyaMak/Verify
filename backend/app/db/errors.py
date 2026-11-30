"""Failures the stored-data routes report. One handler in main.py turns them into HTTP responses."""


class StoreError(Exception):
    status_code = 500
    code: str | None = None  # a stable identifier a client can act on without reading the message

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


class NotReady(StoreError):
    """The analysis exists but not all of it is stored: it is still being saved, or saving was cut short."""

    status_code = 409
    code = "analysis_not_ready"


class ReportIncomplete(StoreError):
    """Everything is stored but some of it cannot be read, so a report would silently leave things out."""

    status_code = 500
    code = "report_incomplete"


class ExportFailed(StoreError):
    status_code = 500
    code = "export_failed"
