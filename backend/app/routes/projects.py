from fastapi import APIRouter, Depends, File, Response, UploadFile
from pydantic import BaseModel, Field

from app.config import MAX_DOCUMENTS_PER_REVIEW, MAX_PROJECT_BYTES
from app.auth import current_user
from app.db import projects
from app.db.errors import Invalid
from app.db.models import (
    FilesSaved,
    ProjectDetail,
    ProjectFileContent,
    ProjectInput,
    ProjectOut,
    ProjectPatch,
    RejectedFile,
)
from app.db.repository import save_project_analysis
from app.llm.project_context import ProjectContext
from app.llm.schemas import ProjectReviewResult
from app.pipeline import review_project
from app.routes.review import MAX_FILE_BYTES, with_documents
from app.routes.uploads import read_uploads

router = APIRouter()


class AnalyzeRequest(BaseModel):
    document_ids: list[str] = Field(default_factory=list, max_length=MAX_DOCUMENTS_PER_REVIEW * 2)


@router.post("/projects", response_model=ProjectOut, status_code=201)
def create_project(body: ProjectInput, user_id: str = Depends(current_user)) -> ProjectOut:
    return projects.create_project(user_id, body.cleaned())


@router.get("/projects", response_model=list[ProjectOut])
def list_projects(user_id: str = Depends(current_user)) -> list[ProjectOut]:
    return projects.list_projects(user_id)


@router.get("/projects/{project_id}", response_model=ProjectDetail)
def get_project(project_id: str, user_id: str = Depends(current_user)) -> ProjectDetail:
    return projects.get_project_detail(user_id, project_id)


@router.patch("/projects/{project_id}", response_model=ProjectOut)
def update_project(project_id: str, body: ProjectPatch, user_id: str = Depends(current_user)) -> ProjectOut:
    cleaned = ProjectContext(project_name=body.name, primary_goal=body.primary_goal, framework=body.framework)
    changes: dict[str, str | None] = {}
    # A field that was sent but cleans to nothing is a request to clear it.
    if body.name is not None:
        changes["name"] = cleaned.project_name
    if body.primary_goal is not None:
        changes["primary_goal"] = cleaned.primary_goal
    if body.framework is not None:
        changes["framework"] = cleaned.framework
    return projects.update_project(user_id, project_id, changes)


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: str, user_id: str = Depends(current_user)) -> Response:
    projects.delete_project(user_id, project_id)
    return Response(status_code=204)


@router.put("/projects/{project_id}/files", response_model=FilesSaved)
def save_files(
    project_id: str, files: list[UploadFile] = File(...), user_id: str = Depends(current_user)
) -> FilesSaved:
    """Add files to the project, replacing any with the same path. A bad file is reported in `rejected`
    and skipped; the rest are saved."""
    uploads = read_uploads(files, max_file_bytes=MAX_FILE_BYTES, max_total_bytes=MAX_PROJECT_BYTES)
    good = [upload for upload in uploads if upload.error is None]
    rejected = [RejectedFile(path=upload.path, error=upload.error) for upload in uploads if upload.error]
    return FilesSaved(files=projects.save_files(user_id, project_id, good), rejected=rejected)


@router.get("/projects/{project_id}/file", response_model=ProjectFileContent)
def get_file(project_id: str, path: str, user_id: str = Depends(current_user)) -> ProjectFileContent:
    return projects.get_file(user_id, project_id, path)


@router.delete("/projects/{project_id}/file", status_code=204)
def delete_file(project_id: str, path: str, user_id: str = Depends(current_user)) -> Response:
    projects.delete_file(user_id, project_id, path)
    return Response(status_code=204)


@router.post("/projects/{project_id}/analyze", response_model=ProjectReviewResult)
def analyze_project(
    project_id: str, body: AnalyzeRequest | None = None, user_id: str = Depends(current_user)
) -> ProjectReviewResult:
    """Review the project's saved files, using its goal and framework as context, and the caller's chosen
    documents if any. The analysis is saved to the project's history."""
    project = projects.get_project(user_id, project_id)
    files = projects.load_for_review(user_id, project.id)
    if not files:
        raise Invalid("Add at least one file to the project before analyzing it.")

    context = ProjectContext(project_name=project.name, primary_goal=project.primary_goal, framework=project.framework)
    result = review_project(files, with_documents(user_id, body.document_ids if body else [], context))
    result.analysis_id = save_project_analysis(
        files, result, context, user_id, project_id=project.id, version_id=project.head_version_id
    )
    return result
