from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.llm.schemas import ReviewResult
from app.pipeline import review_code

router = APIRouter()


class ReviewRequest(BaseModel):
    source: str
    language: str


@router.post("/review", response_model=ReviewResult)
def review(request: ReviewRequest) -> ReviewResult:
    try:
        return review_code(request.source, request.language)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
