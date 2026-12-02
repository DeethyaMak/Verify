import json

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field, computed_field

from app.analysis.estimate import estimate_label, estimate_seconds
from app.analysis.registry import detect_language
from app.auth import enforce_guest_limit, optional_user
from app.config import MAX_PROJECT_BYTES, MAX_PROJECT_FILES
from app.config import MAX_DOCUMENTS_PER_REVIEW
from app.db import documents as documents_db
from app.db import usage as usage_db
from app.db.repository import save_project_analysis, save_single_review
from app.db.rows import SNIPPET_PATH
from app.llm.project_context import ProjectContext
from app.llm.schemas import (
    ProjectReviewResult,
    ReferenceUsed,
    ReviewResult,
    VerificationCounts,
    count_categories,
    count_verification,
)
from app.pipeline import review_code, review_project
from app.routes.uploads import read_uploads

router = APIRouter()

MAX_FILE_BYTES = 200 * 1024
MAX_ESTIMATE_LANGUAGES = 20


class ReviewRequest(BaseModel):
    source: str
    language: str
    context: ProjectContext | None = None
    document_ids: list[str] = Field(default_factory=list, max_length=MAX_DOCUMENTS_PER_REVIEW * 2)


class EstimateRequest(BaseModel):
    """Request shape only -- never the file/snippet contents -- for the heuristic duration estimate."""

    file_count: int = Field(default=0, ge=0, le=MAX_PROJECT_FILES)
    total_bytes: int = Field(default=0, ge=0, le=MAX_PROJECT_BYTES)
    languages: list[str] = Field(default_factory=list, max_length=MAX_ESTIMATE_LANGUAGES)
    document_ids: list[str] = Field(default_factory=list, max_length=MAX_DOCUMENTS_PER_REVIEW * 2)


class EstimateResponse(BaseModel):
    seconds: int
    label: str


class ReviewResponse(ReviewResult):
    """A single review, plus the documents it was judged against. Kept apart from ReviewResult, which is also
    the shape the model is asked to fill in."""

    reference: ReferenceUsed | None = None
    analysis_id: str | None = None  # set when the review was saved to the caller's history

    # The same totals a project result carries.
    @computed_field(alias="verificationCounts")
    @property
    def verification_counts(self) -> VerificationCounts:
        return count_verification(self.issues)

    @computed_field(alias="issuesByCategory")
    @property
    def issues_by_category(self) -> dict[str, int]:
        return count_categories(self.issues)


def with_documents(user_id: str | None, document_ids: list[str], context: ProjectContext | None) -> ProjectContext | None:
    """The context to review with: the caller's chosen documents added to it. Documents belong to an account, so
    choosing any needs a signed-in caller. No documents chosen leaves the context as it was."""
    if not document_ids:
        return context
    if user_id is None:
        raise HTTPException(
            status_code=401,
            detail="Sign in to judge code against your own documents.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    reference = documents_db.load_reference(user_id, document_ids)
    return (context or ProjectContext()).with_reference(reference)


def _used(context: ProjectContext | None) -> ReferenceUsed | None:
    return context.reference.used() if context is not None and context.reference else None


def parse_context(raw: str | None) -> ProjectContext | None:
    """The `context` form field: JSON such as {"projectName": "...", "primaryGoal": "...", "framework": "..."}."""
    if raw is None or not raw.strip():
        return None
    try:
        return ProjectContext.model_validate(json.loads(raw))
    except ValueError:  # invalid JSON, or a field that is not text
        raise HTTPException(
            status_code=400,
            detail='Invalid project context; send JSON like {"projectName": "...", "primaryGoal": "...", "framework": "..."}.',
        ) from None


@router.post("/review/estimate", response_model=EstimateResponse)
def review_estimate(request: EstimateRequest) -> EstimateResponse:
    """A quick, heuristic estimate of how long an audit will take, from request shape alone
    (size/count/language/reference-document workload) -- no parsing, static analysis, or model
    calls. Safe to call on every input change (FE-04F); never saved or counted as a review."""
    seconds = estimate_seconds(
        file_count=request.file_count,
        total_bytes=request.total_bytes,
        language_count=len({language for language in request.languages if language}),
        document_count=len(request.document_ids),
    )
    return EstimateResponse(seconds=seconds, label=estimate_label(seconds))


@router.post("/review", response_model=ReviewResponse)
def review(
    request: ReviewRequest,
    http_request: Request,
    user_id: str | None = Depends(optional_user),
    device_id: str | None = Depends(enforce_guest_limit),
) -> ReviewResponse:
    context = with_documents(user_id, request.document_ids, request.context)
    try:
        result = review_code(request.source, request.language, context)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    analysis_id = save_single_review(
        path=SNIPPET_PATH,
        language=request.language,
        source=request.source,
        result=result,
        source_kind="snippet",
        context=context,
        user_id=user_id,
    )
    if device_id:
        usage_db.record_usage(device_id, count=getattr(http_request.state, "guest_usage_count", None))
    return ReviewResponse(**result.model_dump(), reference=_used(context), analysis_id=analysis_id)


@router.post("/review/file", response_model=ReviewResponse)
def review_file(
    http_request: Request,
    file: UploadFile = File(...),
    language: str | None = Form(default=None),
    context: str | None = Form(default=None),
    document_ids: list[str] = Form(default=[]),
    user_id: str | None = Depends(optional_user),
    device_id: str | None = Depends(enforce_guest_limit),
) -> ReviewResponse:
    project_context = with_documents(user_id, document_ids, parse_context(context))
    raw = file.file.read(MAX_FILE_BYTES + 1)
    if len(raw) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File too large; limit is {MAX_FILE_BYTES // 1024} KB.",
        )

    try:
        source = raw.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File must be UTF-8 text.") from None

    try:
        resolved_language = language or detect_language(file.filename or "")
        result = review_code(source, resolved_language, project_context)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    analysis_id = save_single_review(
        path=file.filename or "file",
        language=resolved_language,
        source=source,
        result=result,
        source_kind="files",
        context=project_context,
        user_id=user_id,
    )
    if device_id:
        usage_db.record_usage(device_id, count=getattr(http_request.state, "guest_usage_count", None))
    return ReviewResponse(**result.model_dump(), reference=_used(project_context), analysis_id=analysis_id)


@router.post("/review/project", response_model=ProjectReviewResult)
def review_project_files(
    http_request: Request,
    files: list[UploadFile] = File(...),
    context: str | None = Form(default=None),
    document_ids: list[str] = Form(default=[]),
    user_id: str | None = Depends(optional_user),
    device_id: str | None = Depends(enforce_guest_limit),
) -> ProjectReviewResult:
    """Review several files at once. Each file's name may carry a relative path (`src/a.py`).

    A bad file (unsupported type, too large, not UTF-8, bad path) is reported on its own entry in
    the response; only request-wide limits fail the whole call. A signed-in caller's review is saved to
    their history; an anonymous one is reviewed but not saved.
    """
    project_context = with_documents(user_id, document_ids, parse_context(context))
    if len(files) > MAX_PROJECT_FILES:
        raise HTTPException(status_code=400, detail=f"Too many files; limit is {MAX_PROJECT_FILES}.")

    project_files = read_uploads(files, max_file_bytes=MAX_FILE_BYTES, max_total_bytes=MAX_PROJECT_BYTES)

    result = review_project(project_files, project_context)
    result.analysis_id = save_project_analysis(project_files, result, project_context, user_id)
    if device_id:
        usage_db.record_usage(device_id, count=getattr(http_request.state, "guest_usage_count", None))
    return result
