from fastapi import APIRouter
from pydantic import BaseModel

from app.analysis.registry import LANGUAGES

router = APIRouter()


class LanguageInfo(BaseModel):
    name: str
    label: str
    extensions: list[str]


@router.get("/languages", response_model=list[LanguageInfo])
def list_languages() -> list[LanguageInfo]:
    """The languages the backend can review and the file extensions that select each one."""
    return [
        LanguageInfo(name=language.name, label=language.label, extensions=list(language.extensions))
        for language in LANGUAGES
    ]
