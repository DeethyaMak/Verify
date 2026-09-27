from fastapi import APIRouter
from pydantic import BaseModel

from app.llm.schemas import ReviewResult
from app.pipeline import review_code

router = APIRouter()


class ReviewRequest(BaseModel):
    source: str


@router.post("/review", response_model=ReviewResult)
def review(request: ReviewRequest) -> ReviewResult:
    return review_code(request.source)
