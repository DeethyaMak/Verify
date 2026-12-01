"""One analysis job and the rules for how its state may change.

queued -> running -> completed | failed, and queued | running -> cancelled. A finished job never changes again.
The worker thread and request threads both touch a job, so every change happens under its lock.

Cancelling is cooperative: a model request already sent cannot be recalled. The job is marked cancelled at once,
the worker stops at its next step, no further file is sent to the model, and a late answer is thrown away. Once the
worker starts saving (`begin_commit`), cancelling is refused, so a cancelled analysis is never in the history.
"""

from __future__ import annotations

import threading
import time
import uuid
from concurrent.futures import Future
from dataclasses import dataclass
from datetime import datetime, timezone

from app.jobs.errors import Finishing, NotCancellable, ResultCancelled, ResultFailed, ResultNotReady
from app.jobs.models import (
    FINISHED,
    AnalysisError,
    AnalysisMetrics,
    AnalysisStage,
    AnalysisStatus,
    Status,
)
from app.llm.schemas import FileReview, ProjectReviewResult
from app.pipeline import FILE_REVIEW, PARSING, PROJECT_REVIEW, RELATIONSHIPS, SAVING, ReviewCancelled, ReviewProgress

# id, name, share of the progress bar. Reviewing the files is where nearly all the time goes.
STAGES = (
    (PARSING, "Reading files", 5),
    (RELATIONSHIPS, "Linking related files", 5),
    (FILE_REVIEW, "Reviewing files", 75),
    (PROJECT_REVIEW, "Cross-file checks", 12),
    (SAVING, "Saving to history", 3),
)
_WEIGHTS = {stage_id: weight for stage_id, _, weight in STAGES}


def _now() -> datetime:
    return datetime.now(timezone.utc)


@dataclass(frozen=True)
class Requester:
    """Who is asking: a signed-in user, a guest's device, or both (a guest who has since signed in)."""

    user_id: str | None = None
    device_id: str | None = None


class _Stage:
    def __init__(self, stage_id: str, name: str):
        self.view = AnalysisStage(id=stage_id, name=name, status="pending")
        self.started_clock = 0.0
        self.passed = False  # completed, or deliberately left out on the way: either way its share of progress is done

    def start(self) -> None:
        self.view.status, self.view.started_at = "running", _now()
        self.started_clock = time.monotonic()

    def end(self, status: str) -> None:
        self.view.status, self.view.completed_at = status, _now()
        if status == "completed":
            self.passed = True
            self.view.duration_ms = round((time.monotonic() - self.started_clock) * 1000)

    def skip(self, *, passed: bool) -> None:
        """It will not run. It has no times, because nothing happened."""
        self.view.status, self.passed = "skipped", passed


class Job(ReviewProgress):
    def __init__(self, owner: Requester, *, total_files: int, estimated_seconds: int):
        self.id = str(uuid.uuid4())  # also the id the analysis is saved under
        # A signed-in caller owns the job by account; a guest by device.
        self.user_id = owner.user_id
        self.device_id = None if owner.user_id else owner.device_id
        self.total_files = total_files
        self.estimated_seconds = estimated_seconds

        self._lock = threading.Lock()
        self._status: Status = "queued"
        self._stages = {stage_id: _Stage(stage_id, name) for stage_id, name, _ in STAGES}
        self._files_indexed = 0
        self._files_done = 0
        self._lines = 0
        self._rate_limited = False
        self._model_started = False
        self._committing = False
        self._result: ProjectReviewResult | None = None
        self._saved: bool | None = None
        self._error: AnalysisError | None = None
        self._started_at: datetime | None = None
        self._started_clock = 0.0
        self._finished_at: datetime | None = None

        # Managed by the JobStore.
        self.future: Future | None = None
        self.worker_done = False  # the worker will do nothing more for this job
        self.holds_guest_slot = self.device_id is not None  # until its guest usage has been settled
        self.finished_clock: float | None = None

    # ------------------------------------------------------------ reading

    def belongs_to(self, requester: Requester) -> bool:
        if self.user_id:
            return requester.user_id == self.user_id
        return requester.device_id == self.device_id

    @property
    def status(self) -> Status:
        with self._lock:
            return self._status

    @property
    def finished(self) -> bool:
        return self.status in FINISHED

    @property
    def used_the_model(self) -> bool:
        with self._lock:
            return self._model_started

    @property
    def was_rate_limited(self) -> bool:
        with self._lock:
            return self._rate_limited

    def snapshot(self) -> AnalysisStatus:
        with self._lock:
            return AnalysisStatus(
                analysis_id=self.id,
                status=self._status,
                progress_percent=self._percent(),
                stages=[stage.view.model_copy() for stage in self._stages.values()],
                metrics=AnalysisMetrics(
                    files_indexed=self._files_indexed, total_files=self.total_files, lines_inspected=self._lines
                ),
                started_at=self._started_at,
                finished_at=self._finished_at,
                estimated_remaining_seconds=self._remaining(),
                saved=self._saved,
                error=self._error,
            )

    def result(self) -> ProjectReviewResult:
        with self._lock:
            if self._status == "completed":
                return self._result
            if self._status == "cancelled":
                raise ResultCancelled("This analysis was cancelled, so it has no results.")
            if self._status == "failed":
                raise ResultFailed("This analysis failed, so it has no results.")
            raise ResultNotReady("This analysis is still running.")

    def _percent(self) -> int:
        if self._status == "completed":
            return 100
        done = 0.0
        for stage_id, stage in self._stages.items():
            if stage.passed:
                done += _WEIGHTS[stage_id]
            elif stage_id == FILE_REVIEW and stage.view.started_at is not None and self.total_files:
                done += _WEIGHTS[stage_id] * min(self._files_done / self.total_files, 1)
        return min(int(done), 99)

    def _remaining(self) -> int | None:
        if self._status == "queued":
            return self.estimated_seconds
        if self._status != "running":
            return None
        left = round(self.estimated_seconds - (time.monotonic() - self._started_clock))
        return left if left > 0 else None  # past the estimate there is nothing honest to say

    # ------------------------------------------------------------ the worker's side

    def start(self) -> bool:
        """queued -> running. False when it was cancelled while waiting."""
        with self._lock:
            if self._status != "queued":
                return False
            self._status, self._started_at = "running", _now()
            self._started_clock = time.monotonic()
            return True

    def start_stage(self, stage: str) -> None:
        with self._lock:
            self._stop_if_cancelled()
            self._advance_to(stage)

    def files_parsed(self, count: int) -> None:
        with self._lock:
            if self._status == "running":
                self._files_indexed = count

    def before_model_call(self) -> None:
        # Checked and recorded in one step: a cancellation either prevents the call or knows it was made.
        with self._lock:
            self._stop_if_cancelled()
            self._model_started = True

    def file_finished(self, review: FileReview, lines: int, *, rate_limited: bool = False) -> None:
        with self._lock:
            if self._status != "running":
                return  # a late answer after cancelling changes nothing
            self._files_done += 1
            self._rate_limited = self._rate_limited or rate_limited
            if review.status == "ok":
                self._lines += lines

    def begin_commit(self, *, will_save: bool) -> bool:
        """The point of no return before saving. False when the job was cancelled first."""
        with self._lock:
            if self._status != "running":
                return False
            self._committing = True
            if will_save:
                self._advance_to(SAVING)
            else:
                self._end_running("completed")
                self._skip_pending(passed=True)
            return True

    def complete(self, result: ProjectReviewResult, *, saved: bool) -> None:
        with self._lock:
            if self._status != "running":
                return
            saving = self._stages[SAVING]
            if saving.view.status == "running":
                saving.end("completed" if saved else "failed")  # saving is best effort; the results still stand
            self._end_running("completed")
            self._skip_pending(passed=True)
            self._result, self._saved = result, saved
            self._finish("completed")

    def fail(self, error: AnalysisError, *, stage: str | None = None) -> None:
        """`stage` is the one at fault when that is not the one running: later steps may have run on nothing."""
        with self._lock:
            if self._status != "running":
                return
            if stage is None:
                self._end_running("failed")
            else:
                self._blame(stage)
            self._error = error
            self._finish("failed")

    # ------------------------------------------------------------ the caller's side

    def cancel(self) -> bool:
        """True when this call cancelled the job, False when it already was (so repeating the request is safe)."""
        with self._lock:
            if self._status == "cancelled":
                return False
            if self._status in FINISHED:
                raise NotCancellable(f"This analysis has already {self._status}, so it can't be cancelled.")
            if self._committing:
                raise Finishing("This analysis is finishing and can no longer be cancelled.")
            self._end_running("cancelled")
            self._finish("cancelled")
            return True

    # ------------------------------------------------------------ helpers (call with the lock held)

    def _stop_if_cancelled(self) -> None:
        if self._status == "cancelled":
            raise ReviewCancelled()

    def _advance_to(self, stage_id: str) -> None:
        """Completes the running stage, marks any passed over as skipped, and starts `stage_id`."""
        self._end_running("completed")
        for other_id, stage in self._stages.items():
            if other_id == stage_id:
                break
            if stage.view.status == "pending":
                stage.skip(passed=True)
        self._stages[stage_id].start()

    def _end_running(self, status: str) -> None:
        for stage in self._stages.values():
            if stage.view.status == "running":
                stage.end(status)

    def _skip_pending(self, *, passed: bool) -> None:
        for stage in self._stages.values():
            if stage.view.status == "pending":
                stage.skip(passed=passed)

    def _blame(self, stage_id: str) -> None:
        """Marks `stage_id` failed and everything after it as not having counted."""
        later = False
        for other_id, stage in self._stages.items():
            if other_id == stage_id:
                stage.view.status, stage.view.duration_ms, stage.passed = "failed", None, False
                later = True
            elif later:
                stage.view = AnalysisStage(id=stage.view.id, name=stage.view.name, status="skipped")
                stage.passed = False

    def _finish(self, status: Status) -> None:
        self._skip_pending(passed=False)  # whatever has not run by now never will
        self._status, self._finished_at = status, _now()
        self.finished_clock = time.monotonic()
