from fastapi import APIRouter, Depends

from app.auth import current_user
from app.db import fixes
from app.db.models import (
    FixAll,
    FixAllRequest,
    FixApplyRequest,
    FixPreview,
    FixPreviewRequest,
    FixSuggestion,
    FixSuggestRequest,
    VersionNode,
)

router = APIRouter()


@router.post("/projects/{project_id}/fixes/suggest", response_model=FixSuggestion)
def suggest_fix(project_id: str, body: FixSuggestRequest, user_id: str = Depends(current_user)) -> FixSuggestion:
    """Find the fix for one finding of a saved analysis. `available` is false when there is none."""
    return fixes.suggest(user_id, project_id, body)


@router.post("/projects/{project_id}/fixes/suggest-all", response_model=FixAll)
def suggest_all_fixes(project_id: str, body: FixAllRequest, user_id: str = Depends(current_user)) -> FixAll:
    """Every fix a saved analysis has that needs no model, to preview and apply together."""
    return fixes.suggest_all(user_id, project_id, body)


@router.post("/projects/{project_id}/fixes/preview", response_model=FixPreview)
def preview_fix(project_id: str, body: FixPreviewRequest, user_id: str = Depends(current_user)) -> FixPreview:
    """The diffs the edits would make to the project's current files. Nothing is changed."""
    return fixes.preview(user_id, project_id, body)


@router.post("/projects/{project_id}/fixes/apply", response_model=VersionNode, status_code=201)
def apply_fix(project_id: str, body: FixApplyRequest, user_id: str = Depends(current_user)) -> VersionNode:
    """Apply the edits and save the result as one new version. Refused (409) if the project's head is not the
    `expected_head` from the preview, and (422) if an edit cannot be applied safely."""
    return fixes.apply(user_id, project_id, body)
