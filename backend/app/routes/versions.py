from fastapi import APIRouter, Depends

from app.auth import current_user
from app.db import projects, versions
from app.db.models import CheckoutInput, ProjectDetail, ProjectFileContent, VersionDetail, VersionDiff, VersionTree

router = APIRouter()


@router.get("/projects/{project_id}/versions", response_model=VersionTree)
def list_versions(project_id: str, user_id: str = Depends(current_user)) -> VersionTree:
    """The project's version tree, oldest first. Each version names its parent, so a branch is a version
    with more than one child."""
    return versions.list_versions(user_id, project_id)


@router.get("/projects/{project_id}/versions/{version_id}", response_model=VersionDetail)
def get_version(project_id: str, version_id: str, user_id: str = Depends(current_user)) -> VersionDetail:
    return versions.get_version(user_id, project_id, version_id)


@router.get("/projects/{project_id}/versions/{version_id}/diff", response_model=VersionDiff)
def get_version_diff(
    project_id: str, version_id: str, path: str, user_id: str = Depends(current_user)
) -> VersionDiff:
    """One file's changes from the version's parent to the version, as a unified diff."""
    return versions.get_version_diff(user_id, project_id, version_id, path)


@router.get("/projects/{project_id}/versions/{version_id}/file", response_model=ProjectFileContent)
def get_version_file(
    project_id: str, version_id: str, path: str, user_id: str = Depends(current_user)
) -> ProjectFileContent:
    return versions.get_version_file(user_id, project_id, version_id, path)


@router.post("/projects/{project_id}/checkout", response_model=ProjectDetail)
def checkout(project_id: str, body: CheckoutInput, user_id: str = Depends(current_user)) -> ProjectDetail:
    """Restore a version: the project's files become that version's files. Nothing is deleted; later
    versions stay in the tree and the next change branches from the restored one."""
    versions.checkout(user_id, project_id, body.version_id)
    return projects.get_project_detail(user_id, project_id)
