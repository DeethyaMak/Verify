import json

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel

from app.analysis.registry import detect_language
from app.auth import enforce_guest_limit, optional_user
from app.config import MAX_PROJECT_BYTES, MAX_PROJECT_FILES
from app.db import usage as usage_db
from app.db.repository import save_project_analysis, save_single_review
from app.db.rows import SNIPPET_PATH
from app.llm.project_context import ProjectContext
from app.llm.schemas import ProjectReviewResult, ReviewResult
from app.pipeline import review_code, review_project
from app.routes.uploads import read_uploads

router = APIRouter()

MAX_FILE_BYTES = 200 * 1024


class ReviewRequest(BaseModel):
    source: str
    language: str
    context: ProjectContext | None = None


def _parse_context(raw: str | None) -> ProjectContext | None:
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


@router.post("/review", response_model=ReviewResult)
def review(
    request: ReviewRequest,
    http_request: Request,
    user_id: str | None = Depends(optional_user),
    device_id: str | None = Depends(enforce_guest_limit),
) -> ReviewResult:
    try:
        result = review_code(request.source, request.language, request.context)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    save_single_review(
        path=SNIPPET_PATH,
        language=request.language,
        source=request.source,
        result=result,
        source_kind="snippet",
        context=request.context,
        user_id=user_id,
    )
    if device_id:
        usage_db.record_usage(device_id, count=getattr(http_request.state, "guest_usage_count", None))
    return result


@router.post("/review/file", response_model=ReviewResult)
def review_file(
    http_request: Request,
    file: UploadFile = File(...),
    language: str | None = Form(default=None),
    context: str | None = Form(default=None),
    user_id: str | None = Depends(optional_user),
    device_id: str | None = Depends(enforce_guest_limit),
) -> ReviewResult:
    project_context = _parse_context(context)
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

    save_single_review(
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
    return result


@router.post("/review/project", response_model=ProjectReviewResult)
def review_project_files(
    http_request: Request,
    files: list[UploadFile] = File(...),
    context: str | None = Form(default=None),
    user_id: str | None = Depends(optional_user),
    device_id: str | None = Depends(enforce_guest_limit),
) -> ProjectReviewResult:
    """Review several files at once. Each file's name may carry a relative path (`src/a.py`).

    A bad file (unsupported type, too large, not UTF-8, bad path) is reported on its own entry in
    the response; only request-wide limits fail the whole call. A signed-in caller's review is saved to
    their history; an anonymous one is reviewed but not saved.
    """
    project_context = _parse_context(context)
    if len(files) > MAX_PROJECT_FILES:
        raise HTTPException(status_code=400, detail=f"Too many files; limit is {MAX_PROJECT_FILES}.")

    project_files = read_uploads(files, max_file_bytes=MAX_FILE_BYTES, max_total_bytes=MAX_PROJECT_BYTES)

    result = review_project(project_files, project_context)
    result.analysis_id = save_project_analysis(project_files, result, project_context, user_id)
    if device_id:
        usage_db.record_usage(device_id, count=getattr(http_request.state, "guest_usage_count", None))
    return result
