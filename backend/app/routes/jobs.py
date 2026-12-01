"""Analyses that run in the background: start one, follow its progress, cancel it, read its results.
(BE-ANALYSIS-01 and 02.) The `/review` routes still run a review within the request."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile

from app import auth
from app.analysis.estimate import estimate_seconds
from app.analysis.registry import detect_language, is_supported
from app.config import MAX_PROJECT_BYTES, MAX_PROJECT_FILES
from app.db import repository
from app.db import usage as usage_db
from app.db.rows import SNIPPET_PATH
from app.jobs.errors import DeviceIdRequired
from app.jobs.job import Job, Requester
from app.jobs.models import AnalysisStatus
from app.jobs.runner import Work, cancel_job, run_job
from app.jobs.store import JobStore, get_job_store
from app.llm.project_context import ProjectContext
from app.llm.schemas import ProjectReviewResult, ReviewResult
from app.pipeline import review_project, review_snippet
from app.routes.review import MAX_FILE_BYTES, ReviewRequest, parse_context, with_documents
from app.routes.uploads import read_uploads

router = APIRouter(prefix="/analysis-jobs", tags=["analysis jobs"])


def requester(
    user_id: str | None = Depends(auth.optional_user),
    device_id: str | None = Depends(auth.valid_device_id),
) -> Requester:
    return Requester(user_id=user_id, device_id=device_id)


def new_job_owner(caller: Requester = Depends(requester)) -> Requester:
    """Who a new job will belong to. A guest must send a device id: without one, nothing could tell their job
    apart from anyone else's, so nothing could limit who reads or cancels it. (The guest review limit is
    checked when the job is added, counting reviews that are still running.)"""
    if caller.user_id is None and caller.device_id is None:
        raise DeviceIdRequired("Send an X-Device-Id header, or sign in, to start an analysis.")
    return caller


def _no_store(response: Response) -> None:
    response.headers["Cache-Control"] = "private, no-store"


@router.post("", status_code=202, response_model=AnalysisStatus, response_model_exclude_none=True)
def start_project_analysis(
    response: Response,
    files: list[UploadFile] = File(...),
    context: str | None = Form(default=None),
    document_ids: list[str] = Form(default=[]),
    owner: Requester = Depends(new_job_owner),
    store: JobStore = Depends(get_job_store),
) -> AnalysisStatus:
    """The background form of `POST /review/project`; takes the same fields."""
    project_context = with_documents(owner.user_id, document_ids, parse_context(context))
    if len(files) > MAX_PROJECT_FILES:
        raise HTTPException(status_code=400, detail=f"Too many files; limit is {MAX_PROJECT_FILES}.")
    project_files = read_uploads(files, max_file_bytes=MAX_FILE_BYTES, max_total_bytes=MAX_PROJECT_BYTES)

    languages = set()
    for file in project_files:
        try:
            languages.add(detect_language(file.path))
        except ValueError:
            pass  # reported on the file itself by the review
    job = Job(
        owner,
        total_files=len(project_files),
        estimated_seconds=estimate_seconds(
            file_count=len(project_files),
            total_bytes=sum(len(file.source.encode("utf-8")) for file in project_files),
            language_count=len(languages),
            document_count=len(document_ids),
        ),
    )
    work = Work(
        review=lambda progress: review_project(project_files, project_context, progress),
        save=lambda result, job_id: repository.save_project_analysis(
            project_files, result, project_context, owner.user_id, analysis_id=job_id
        ),
    )
    _no_store(response)
    return _start(store, job, work)


@router.post("/snippet", status_code=202, response_model=AnalysisStatus, response_model_exclude_none=True)
def start_snippet_analysis(
    request: ReviewRequest,
    response: Response,
    owner: Requester = Depends(new_job_owner),
    store: JobStore = Depends(get_job_store),
) -> AnalysisStatus:
    """The background form of `POST /review`; takes the same body."""
    context: ProjectContext | None = with_documents(owner.user_id, request.document_ids, request.context)
    if not is_supported(request.language):
        raise HTTPException(status_code=400, detail=f"Unsupported language: {request.language!r}.")
    size = len(request.source.encode("utf-8"))
    if size > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail=f"Snippet too large; limit is {MAX_FILE_BYTES // 1024} KB.")

    job = Job(
        owner,
        total_files=1,
        estimated_seconds=estimate_seconds(
            file_count=1, total_bytes=size, language_count=1, document_count=len(request.document_ids)
        ),
    )

    def save(result: ProjectReviewResult, job_id: str) -> str | None:
        review = result.files[0]
        return repository.save_single_review(
            path=SNIPPET_PATH,
            language=request.language,
            source=request.source,
            result=ReviewResult(issues=review.issues, summary=review.summary or ""),
            source_kind="snippet",
            context=context,
            user_id=owner.user_id,
            analysis_id=job_id,
        )

    work = Work(
        review=lambda progress: review_snippet(
            request.source, request.language, path=SNIPPET_PATH, context=context, progress=progress
        ),
        save=save,
    )
    _no_store(response)
    return _start(store, job, work)


def _start(store: JobStore, job: Job, work: Work) -> AnalysisStatus:
    guest_reviews_left = None
    if job.device_id is not None:
        guest_reviews_left = auth.GUEST_REVIEW_LIMIT - usage_db.get_usage_count(job.device_id)
    store.add(job, guest_reviews_left=guest_reviews_left, guest_limit_message=auth.CAP_REACHED_MESSAGE)
    queued = job.snapshot()  # taken before it is submitted, so the reply always says "queued"
    store.submit(job, lambda: run_job(job, work))
    return queued


@router.get("/{analysis_id}", response_model=AnalysisStatus, response_model_exclude_none=True)
def get_status(
    analysis_id: str,
    response: Response,
    caller: Requester = Depends(requester),
    store: JobStore = Depends(get_job_store),
) -> AnalysisStatus:
    _no_store(response)
    return store.get(analysis_id, caller).snapshot()


@router.get("/{analysis_id}/result", response_model=ProjectReviewResult)
def get_result(
    analysis_id: str,
    response: Response,
    caller: Requester = Depends(requester),
    store: JobStore = Depends(get_job_store),
) -> ProjectReviewResult:
    """The same shape `POST /review/project` returns. Only a completed analysis has results."""
    _no_store(response)
    return store.get(analysis_id, caller).result()


@router.post("/{analysis_id}/cancel", response_model=AnalysisStatus, response_model_exclude_none=True)
def cancel_analysis(
    analysis_id: str,
    response: Response,
    caller: Requester = Depends(requester),
    store: JobStore = Depends(get_job_store),
) -> AnalysisStatus:
    """Cancel a queued or running analysis. Cancelling a cancelled one again succeeds and changes nothing."""
    job = store.get(analysis_id, caller)
    cancel_job(job)
    _no_store(response)
    return job.snapshot()
