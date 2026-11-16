"""A user's saved projects and the files in them. Every query is limited to `user_id`; another user's
project looks exactly like one that does not exist."""

from __future__ import annotations

from typing import Any

from postgrest.exceptions import APIError

from app.config import MAX_PROJECT_BYTES, MAX_PROJECT_FILES
from app.db import store, versions
from app.db.errors import Conflict, Invalid, NotFound, TooLarge
from app.db.models import ProjectDetail, ProjectFileContent, ProjectFileInfo, ProjectOut
from app.llm.project_context import ProjectContext
from app.pipeline import ProjectFile

_UNIQUE_VIOLATION = "23505"
_NAME_TAKEN = "You already have a project with that name."


def _project_out(row: dict[str, Any]) -> ProjectOut:
    def counted(key: str) -> int:
        return (row.get(key) or [{}])[0].get("count", 0)

    return ProjectOut(
        id=row["id"],
        name=row["name"],
        primary_goal=row.get("primary_goal"),
        framework=row.get("framework"),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        file_count=counted("project_files"),
        analysis_count=counted("analyses"),
        head_version_id=row.get("head_version_id"),
    )


_PROJECT_COLUMNS = "*, project_files(count), analyses(count)"


def _owned_row(user_id: str, project_id: str) -> dict[str, Any]:
    return store.owned_project(user_id, project_id, _PROJECT_COLUMNS)


def _working_copy(project_id: str) -> dict[str, str]:
    """The project's files now, as {path: text}."""
    rows = store.client().table("project_files").select("path, content").eq("project_id", project_id).execute().data
    return {row["path"]: row["content"] for row in rows}


# ---------------------------------------------------------------- projects


def create_project(user_id: str, context: ProjectContext) -> ProjectOut:
    if not context.project_name:
        raise Invalid("A project needs a name.")
    row = {"user_id": user_id, "name": context.project_name, "primary_goal": context.primary_goal, "framework": context.framework}
    try:
        created = store.client().table("projects").insert(row).execute().data[0]
    except APIError as exc:
        if exc.code == _UNIQUE_VIOLATION:
            raise Conflict(_NAME_TAKEN) from None
        raise
    return get_project(user_id, created["id"])


def list_projects(user_id: str) -> list[ProjectOut]:
    rows = (
        store.client()
        .table("projects")
        .select(_PROJECT_COLUMNS)
        .eq("user_id", user_id)
        .order("updated_at", desc=True)
        .execute()
        .data
    )
    return [_project_out(row) for row in rows]


def get_project(user_id: str, project_id: str) -> ProjectOut:
    return _project_out(_owned_row(user_id, project_id))


def get_project_detail(user_id: str, project_id: str) -> ProjectDetail:
    project = get_project(user_id, project_id)
    return ProjectDetail(**project.model_dump(), files=list_files(user_id, project.id))


def update_project(user_id: str, project_id: str, changes: dict[str, str | None]) -> ProjectOut:
    """`changes` holds only the fields to change; an empty goal or framework clears it."""
    project = get_project(user_id, project_id)
    if "name" in changes and not changes["name"]:
        raise Invalid("A project needs a name.")
    if not changes:
        return project
    try:
        store.client().table("projects").update(changes).eq("id", project.id).eq("user_id", user_id).execute()
    except APIError as exc:
        if exc.code == _UNIQUE_VIOLATION:
            raise Conflict(_NAME_TAKEN) from None
        raise
    return get_project(user_id, project.id)


def delete_project(user_id: str, project_id: str) -> None:
    project = get_project(user_id, project_id)
    # Files go with the project (cascade); its past analyses stay in History with no project.
    store.client().table("projects").delete().eq("id", project.id).eq("user_id", user_id).execute()


# ---------------------------------------------------------------- files


def _info(row: dict[str, Any]) -> ProjectFileInfo:
    return ProjectFileInfo(
        path=row["path"],
        language=row.get("language"),
        size=len(row["content"].encode("utf-8")),
        updated_at=row.get("updated_at"),
    )


def list_files(user_id: str, project_id: str) -> list[ProjectFileInfo]:
    project = get_project(user_id, project_id)
    rows = (
        store.client()
        .table("project_files")
        .select("path, language, content, updated_at")
        .eq("project_id", project.id)
        .order("path")
        .execute()
        .data
    )
    return [_info(row) for row in rows]


def get_file(user_id: str, project_id: str, path: str) -> ProjectFileContent:
    project = get_project(user_id, project_id)
    found = (
        store.client()
        .table("project_files")
        .select("path, language, content")
        .eq("project_id", project.id)
        .eq("path", path)
        .limit(1)
        .execute()
        .data
    )
    if not found:
        raise NotFound("File not found.")
    return ProjectFileContent(**found[0])


def save_files(user_id: str, project_id: str, files: list[ProjectFile]) -> list[ProjectFileInfo]:
    """Add the files, replacing any with the same path, and record the result as a new version. Fails as
    a whole when the project would end up with too many files or too much text, so a project never goes
    over the same limits as a review. Saving text a file already holds creates no version."""
    project = _project_out(_owned_row(user_id, project_id))
    before = _working_copy(project.id)
    after = {**before, **{file.path: file.source for file in files}}
    if len(after) > MAX_PROJECT_FILES:
        raise Invalid(f"A project can hold {MAX_PROJECT_FILES} files; this would make {len(after)}.")
    if sum(len(text.encode("utf-8")) for text in after.values()) > MAX_PROJECT_BYTES:
        raise TooLarge(f"A project can hold {MAX_PROJECT_BYTES // 1024} KB of code in total.")

    versions.commit(user_id, project.id, project.head_version_id, before, after, source="upload")
    return list_files(user_id, project.id)


def delete_file(user_id: str, project_id: str, path: str) -> None:
    project = _project_out(_owned_row(user_id, project_id))
    before = _working_copy(project.id)
    if path not in before:
        raise NotFound("File not found.")
    after = {name: text for name, text in before.items() if name != path}
    versions.commit(user_id, project.id, project.head_version_id, before, after, source="manual")


def load_for_review(user_id: str, project_id: str) -> list[ProjectFile]:
    """The saved files as the review pipeline takes them."""
    project = get_project(user_id, project_id)
    rows = (
        store.client()
        .table("project_files")
        .select("path, content")
        .eq("project_id", project.id)
        .order("path")
        .execute()
        .data
    )
    return [ProjectFile(path=row["path"], source=row["content"]) for row in rows]
