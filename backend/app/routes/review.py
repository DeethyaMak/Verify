from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

from app.analysis.registry import detect_language
from app.llm.schemas import ReviewResult
from app.pipeline import review_code

router = APIRouter()

MAX_FILE_BYTES = 200 * 1024


class ReviewRequest(BaseModel):
    source: str
    language: str


@router.post("/review", response_model=ReviewResult)
def review(request: ReviewRequest) -> ReviewResult:
    try:
        return review_code(request.source, request.language)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/review/file", response_model=ReviewResult)
def review_file(
    file: UploadFile = File(...),
    language: str | None = Form(default=None),
) -> ReviewResult:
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
        return review_code(source, resolved_language)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
