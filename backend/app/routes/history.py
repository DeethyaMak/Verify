from typing import Literal

from fastapi import APIRouter, Depends, Query, Response

from app.auth import current_user
from app.db import history
from app.db.models import AnalysisPage, SavedAnalysis
from app.reports.export import markdown_report

router = APIRouter()


@router.get("/analyses", response_model=AnalysisPage)
def list_analyses(
    project_id: str | None = Query(default=None, description='A project id, or "none" for analyses with no project'),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user_id: str = Depends(current_user),
) -> AnalysisPage:
    items, total = history.list_analyses(user_id, project_id=project_id, limit=limit, offset=offset)
    return AnalysisPage(items=items, total=total)


@router.get("/analyses/{analysis_id}", response_model=SavedAnalysis)
def get_analysis(analysis_id: str, user_id: str = Depends(current_user)) -> SavedAnalysis:
    return history.get_analysis(user_id, analysis_id)


@router.get(
    "/analyses/{analysis_id}/export",
    response_class=Response,
    responses={200: {"content": {"text/markdown": {}}, "description": "The report, as a download"}},
)
def export_analysis(
    analysis_id: str,
    export_format: Literal["md"] = Query(alias="format", description="Only Markdown is supported so far"),
    user_id: str = Depends(current_user),
) -> Response:
    filename, body = markdown_report(user_id, analysis_id)
    return Response(
        content=body,
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/analyses/{analysis_id}", status_code=204)
def delete_analysis(analysis_id: str, user_id: str = Depends(current_user)) -> Response:
    history.delete_analysis(user_id, analysis_id)
    return Response(status_code=204)
