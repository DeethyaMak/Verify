"""Keeps analysis jobs and runs them in background threads.

Jobs live in this process's memory: run one backend process, and expect unfinished jobs to be gone after a
restart (completed analyses of signed-in users are in the database under the same id). A finished job, with
its results, is dropped after JOB_TTL_SECONDS. Uploaded source is held only until its job finishes.
"""

from __future__ import annotations

import threading
import time
from concurrent.futures import Executor, ThreadPoolExecutor
from typing import Callable

from app.config import JOB_TTL_SECONDS, JOB_WORKERS, MAX_ACTIVE_JOBS_PER_OWNER, MAX_PENDING_JOBS, MAX_STORED_JOBS
from app.db.errors import NotFound
from app.jobs.errors import GuestLimitReached, ServerBusy, TooManyActive
from app.jobs.job import Job, Requester


class JobStore:
    def __init__(
        self,
        executor: Executor | None = None,
        *,
        ttl_seconds: float = JOB_TTL_SECONDS,
        max_active_per_owner: int = MAX_ACTIVE_JOBS_PER_OWNER,
        max_pending: int = MAX_PENDING_JOBS,
        max_stored: int = MAX_STORED_JOBS,
    ):
        self._executor = executor or ThreadPoolExecutor(max_workers=JOB_WORKERS, thread_name_prefix="analysis-job")
        self.ttl_seconds = ttl_seconds
        self.max_active_per_owner = max_active_per_owner
        self.max_pending = max_pending
        self.max_stored = max_stored
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()

    def add(self, job: Job, *, guest_reviews_left: int | None = None, guest_limit_message: str = "") -> None:
        """Registers a new job, or refuses it. Checked and added in one step, so two requests sent together
        cannot both slip under a limit."""
        with self._lock:
            self._prune(room_for=1)
            if job.device_id is not None and guest_reviews_left is not None:
                # Reviews still running will count against the guest limit too.
                reserved = sum(1 for other in self._jobs.values() if other.holds_guest_slot and other.device_id == job.device_id)
                if reserved >= guest_reviews_left:
                    raise GuestLimitReached(guest_limit_message)
            active = sum(
                1
                for other in self._jobs.values()
                if not other.finished and (other.user_id, other.device_id) == (job.user_id, job.device_id)
            )
            if active >= self.max_active_per_owner:
                raise TooManyActive("You already have analyses running. Wait for one to finish, or cancel it.")
            # A cancelled job still occupies a worker until its last model call returns, so count those too.
            if sum(1 for other in self._jobs.values() if not other.worker_done) >= self.max_pending:
                raise ServerBusy("Too many analyses are running right now. Try again in a minute.")
            self._jobs[job.id] = job

    def submit(self, job: Job, work: Callable[[], None]) -> None:
        job.future = self._executor.submit(work)

    def get(self, job_id: str, requester: Requester) -> Job:
        """The caller's job. Someone else's looks exactly like one that does not exist."""
        with self._lock:
            self._prune()
            job = self._jobs.get(job_id)
        if job is None or not job.belongs_to(requester):
            raise NotFound("Analysis not found.")
        return job

    def _prune(self, *, room_for: int = 0) -> None:
        """Drops finished jobs that are too old, then the oldest ones if there are more than can be kept."""
        now = time.monotonic()
        finished = sorted(
            (job for job in self._jobs.values() if job.worker_done and job.finished_clock is not None),
            key=lambda job: job.finished_clock,
        )
        excess = len(self._jobs) + room_for - self.max_stored
        for position, job in enumerate(finished):
            if position < excess or now - job.finished_clock >= self.ttl_seconds:
                del self._jobs[job.id]

    def shutdown(self) -> None:
        self._executor.shutdown(wait=True, cancel_futures=True)


_store = JobStore()


def get_job_store() -> JobStore:
    return _store
