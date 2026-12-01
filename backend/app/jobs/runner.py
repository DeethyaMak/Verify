"""Runs one analysis job in a worker thread, and stops one that is cancelled."""

from __future__ import annotations

import logging
import threading
from dataclasses import dataclass
from typing import Callable

from app.db import repository
from app.db import usage as usage_db
from app.jobs.job import Job
from app.jobs.models import AnalysisError, FileError
from app.llm.schemas import ProjectReviewResult
from app.pipeline import FILE_REVIEW, ReviewCancelled

logger = logging.getLogger(__name__)
_settle_lock = threading.Lock()


@dataclass(frozen=True)
class Work:
    """What a job does. Both are closures holding the uploaded source, which is dropped when the job ends."""

    review: Callable[[Job], ProjectReviewResult]
    # Saves a signed-in caller's result under the job's id; returns that id, or None when saving failed.
    save: Callable[[ProjectReviewResult, str], str | None]


def run_job(job: Job, work: Work) -> None:
    try:
        if not job.start():
            return  # cancelled while it was waiting
        result = work.review(job)

        if not any(review.status == "ok" for review in result.files):
            job.fail(_nothing_reviewed(job, result), stage=FILE_REVIEW)
            return

        will_save = job.user_id is not None and repository.SAVE_ANALYSES
        if not job.begin_commit(will_save=will_save):
            return  # cancelled: nothing is saved and the result is dropped
        saved_id = work.save(result, job.id) if will_save else None
        result.analysis_id = saved_id
        settle_guest_usage(job, count_it=True)  # before "completed" is visible, so the next request sees it
        job.complete(result, saved=saved_id is not None)
    except ReviewCancelled:
        pass  # the job is already marked cancelled
    except Exception:
        logger.exception("Analysis job %s failed", job.id)
        job.fail(AnalysisError(code="internal_error", message="The analysis failed. Please try again."))
    finally:
        if job.status == "failed":
            settle_guest_usage(job, count_it=False)  # a guest got nothing, so it costs them nothing
        job.worker_done = True


def cancel_job(job: Job) -> None:
    """Cancels `job`. Safe to repeat; raises when it has already completed or failed, or is being saved."""
    if not job.cancel():
        return
    if job.future is not None and job.future.cancel():
        job.worker_done = True  # it was still waiting, so it will never run
    # Once the model has been asked, the review has used quota, so it counts. Otherwise starting and
    # cancelling over and over would be a way to use the shared model quota without limit.
    settle_guest_usage(job, count_it=job.used_the_model)


def settle_guest_usage(job: Job, *, count_it: bool) -> None:
    """Records (or waives) a guest's use of one free review, once per job."""
    with _settle_lock:
        if not job.holds_guest_slot or job.device_id is None:
            return
        if count_it:
            usage_db.record_usage(job.device_id)
        job.holds_guest_slot = False


def _nothing_reviewed(job: Job, result: ProjectReviewResult) -> AnalysisError:
    reasons = [FileError(path=review.path, message=review.error or "The review failed.") for review in result.files]
    messages = {reason.message for reason in reasons}
    return AnalysisError(
        code="model_rate_limited" if job.was_rate_limited else "no_files_reviewed",
        message=messages.pop() if len(messages) == 1 else "None of the files could be reviewed.",
        files=reasons,
    )
