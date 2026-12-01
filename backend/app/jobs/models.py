"""The status of an analysis job, as the Analysis page reads it. Sent with camelCase keys (BE-ANALYSIS-01).
Everything a screen needs to act on is a fixed value; `name` and `message` are only for showing to people."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

Status = Literal["queued", "running", "completed", "failed", "cancelled"]
StageStatus = Literal["pending", "running", "completed", "failed", "cancelled", "skipped"]
StageId = Literal["parsing", "relationships", "file_review", "project_review", "saving"]
ErrorCode = Literal["model_rate_limited", "no_files_reviewed", "internal_error"]

FINISHED: tuple[Status, ...] = ("completed", "failed", "cancelled")


class _CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class AnalysisStage(_CamelModel):
    id: StageId
    name: str
    status: StageStatus
    started_at: datetime | None = None
    completed_at: datetime | None = None
    duration_ms: int | None = None  # set once the stage has completed


class AnalysisMetrics(_CamelModel):
    """Only what the review really measures. Data-flow paths and rules evaluated are not measured, so not reported."""

    files_indexed: int  # files read and parsed
    total_files: int
    lines_inspected: int  # lines in the files reviewed so far


class FileError(_CamelModel):
    path: str
    message: str


class AnalysisError(_CamelModel):
    code: ErrorCode
    message: str
    files: list[FileError] | None = None  # why each file could not be reviewed


class AnalysisStatus(_CamelModel):
    analysis_id: str
    status: Status
    progress_percent: int  # 0-100, never goes down; 100 only when completed
    stages: list[AnalysisStage]
    metrics: AnalysisMetrics
    started_at: datetime | None = None  # absent while queued
    finished_at: datetime | None = None  # set when completed, failed or cancelled
    estimated_remaining_seconds: int | None = None  # a rough guess; absent once finished or overdue
    saved: bool | None = None  # when completed: whether it is in the caller's history
    error: AnalysisError | None = None  # set when failed
