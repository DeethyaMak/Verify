"""A project's versions: a tree of whole-project snapshots.

A version records `manifest` ({path: sha256}) and what changed from its parent. File text lives once per
distinct content in `file_blobs`. Writes go through two Postgres functions (`commit_version`,
`checkout_version`) so a version, its blobs, the head pointer and the working copy in `project_files`
change together or not at all. Every query is limited to `user_id`."""

from __future__ import annotations

from typing import Any, Iterable

from postgrest.exceptions import APIError

from app.analysis.registry import detect_language
from app.db import diffing, store
from app.db.errors import Conflict, Invalid, NotFound
from app.db.models import (
    ProjectFileContent,
    VersionAnalysis,
    VersionDetail,
    VersionDiff,
    VersionFile,
    VersionNode,
    VersionTree,
)
from app.db.rows import source_hash

_HEAD_MOVED = "The project changed while you were working. Reload it and try again."

# Error codes the Postgres functions raise.
_NOT_FOUND, _HEAD_MOVED_CODE, _BAD_REQUEST = "VF404", "VF409", "VF400"


def language_of(path: str) -> str | None:
    try:
        return detect_language(path)
    except ValueError:
        return None  # kept, but a review will report it as unsupported


def _translate(exc: APIError) -> Exception:
    if exc.code == _NOT_FOUND:
        return NotFound("Not found.")
    if exc.code == _HEAD_MOVED_CODE:
        return Conflict(_HEAD_MOVED)
    if exc.code == _BAD_REQUEST:
        return Invalid("The version could not be saved.")
    return exc


# ---------------------------------------------------------------- writing


def commit(
    user_id: str,
    project_id: str,
    head_id: str | None,
    before: dict[str, str],
    after: dict[str, str],
    *,
    source: str,
    message: str | None = None,
    analysis_id: str | None = None,
) -> str | None:
    """Make `after` ({path: text}) the project's files and record it as a child of `head_id`.

    `before` is what the project holds now. Returns the new version's id, or None when nothing differs.
    Raises Conflict when the head moved since the caller read it (two tabs, say)."""
    changes = diffing.changes_between(before, after)
    if not changes:
        return None

    hashes = {path: source_hash(text) for path, text in after.items()}
    previous = {path: source_hash(text) for path, text in before.items()}
    # Unchanged files already have a blob once the project has a head; before that, send them all.
    send = [path for path in after if head_id is None or previous.get(path) != hashes[path]]
    blobs = list({hashes[path]: {"sha": hashes[path], "content": after[path]} for path in send}.values())

    params = {
        "p_user_id": user_id,
        "p_project_id": project_id,
        "p_expected_head": head_id,
        "p_source": source,
        "p_message": message or diffing.describe_changes(changes),
        "p_manifest": hashes,
        "p_changes": changes,
        "p_blobs": blobs,
        "p_languages": {path: language_of(path) for path in after},
        "p_analysis_id": analysis_id,
    }
    try:
        return store.client().rpc("commit_version", params).execute().data
    except APIError as exc:
        raise _translate(exc) from None


def checkout(user_id: str, project_id: str, version_id: str) -> None:
    """Make the project's files match `version_id` and move head there. Nothing is deleted: the versions
    after it stay in the tree, and the next change becomes a new branch."""
    project = store.owned_project(user_id, project_id, "id")
    version = _version_row(user_id, project["id"], version_id)
    params = {
        "p_user_id": user_id,
        "p_project_id": project["id"],
        "p_version_id": version["id"],
        "p_languages": {path: language_of(path) for path in version["manifest"]},
    }
    try:
        store.client().rpc("checkout_version", params).execute()
    except APIError as exc:
        raise _translate(exc) from None


# ---------------------------------------------------------------- reading


def _version_row(user_id: str, project_id: str, version_id: str) -> dict[str, Any]:
    found = (
        store.client()
        .table("project_versions")
        .select("*")
        .eq("id", store.valid_id(version_id))
        .eq("project_id", project_id)
        .eq("user_id", user_id)
        .limit(1)
        .execute()
        .data
    )
    if not found:
        raise NotFound("Version not found.")
    return found[0]


def _blobs(user_id: str, shas: Iterable[str]) -> dict[str, str]:
    wanted = sorted(set(shas))
    if not wanted:
        return {}
    rows = store.client().table("file_blobs").select("sha, content").eq("user_id", user_id).in_("sha", wanted).execute().data
    return {row["sha"]: row["content"] for row in rows}


def _node(row: dict[str, Any], head_id: str | None, analysis: VersionAnalysis | None = None) -> VersionNode:
    changes = row.get("changes") or []
    return VersionNode(
        id=row["id"],
        parent_id=row.get("parent_id"),
        source=row["source"],
        message=row["message"],
        created_at=row["created_at"],
        file_count=len(row.get("manifest") or {}),
        files_changed=len(changes),
        added=sum(change.get("added", 0) for change in changes),
        removed=sum(change.get("removed", 0) for change in changes),
        is_head=row["id"] == head_id,
        analysis=analysis,
    )


def _latest_analyses(user_id: str, project_id: str) -> dict[str, VersionAnalysis]:
    """The newest analysis per version, so the tree can show how issue counts moved between versions."""
    rows = (
        store.client()
        .table("analyses")
        .select("id, version_id, stats, created_at")
        .eq("project_id", project_id)
        .eq("user_id", user_id)
        .execute()
        .data
    )
    latest: dict[str, VersionAnalysis] = {}
    for row in sorted(rows, key=lambda r: r["created_at"]):
        if row.get("version_id"):
            latest[row["version_id"]] = VersionAnalysis(
                id=row["id"],
                total_issues=(row.get("stats") or {}).get("total_issues", 0),
                created_at=row["created_at"],
            )
    return latest


def list_versions(user_id: str, project_id: str) -> VersionTree:
    project = store.owned_project(user_id, project_id, "id, head_version_id")
    head_id = project.get("head_version_id")
    rows = (
        store.client()
        .table("project_versions")
        .select("id, parent_id, source, message, created_at, manifest, changes")
        .eq("project_id", project["id"])
        .eq("user_id", user_id)
        .order("created_at")
        .execute()
        .data
    )
    analyses = _latest_analyses(user_id, project["id"])
    return VersionTree(head_id=head_id, versions=[_node(row, head_id, analyses.get(row["id"])) for row in rows])


def get_version(user_id: str, project_id: str, version_id: str) -> VersionDetail:
    project = store.owned_project(user_id, project_id, "id, head_version_id")
    row = _version_row(user_id, project["id"], version_id)
    manifest: dict[str, str] = row["manifest"]
    changes = {change["path"]: change for change in row.get("changes") or []}
    blobs = _blobs(user_id, manifest.values())

    files = []
    for path in sorted(manifest.keys() | changes.keys()):
        change = changes.get(path, {})
        text = blobs.get(manifest[path]) if path in manifest else None
        files.append(
            VersionFile(
                path=path,
                status=change.get("status", "unchanged"),
                added=change.get("added", 0),
                removed=change.get("removed", 0),
                size=None if text is None else len(text.encode("utf-8")),
            )
        )
    analysis = _latest_analyses(user_id, project["id"]).get(row["id"])
    node = _node(row, project.get("head_version_id"), analysis)
    return VersionDetail(**node.model_dump(), files=files)


def get_version_file(user_id: str, project_id: str, version_id: str, path: str) -> ProjectFileContent:
    project = store.owned_project(user_id, project_id, "id")
    row = _version_row(user_id, project["id"], version_id)
    sha = row["manifest"].get(path)
    if sha is None:
        raise NotFound("File not found in this version.")
    text = _blobs(user_id, [sha]).get(sha)
    if text is None:
        raise NotFound("The stored file is missing.")
    return ProjectFileContent(path=path, language=language_of(path), content=text)


def get_version_diff(user_id: str, project_id: str, version_id: str, path: str) -> VersionDiff:
    """One file's changes from the version's parent to the version. A root version diffs against nothing."""
    project = store.owned_project(user_id, project_id, "id")
    row = _version_row(user_id, project["id"], version_id)
    parent_manifest: dict[str, str] = {}
    if row.get("parent_id"):
        parent_manifest = _version_row(user_id, project["id"], row["parent_id"])["manifest"]

    new_sha, old_sha = row["manifest"].get(path), parent_manifest.get(path)
    if new_sha is None and old_sha is None:
        raise NotFound("File not found in this version.")

    blobs = _blobs(user_id, [sha for sha in (new_sha, old_sha) if sha])
    if any(sha is not None and sha not in blobs for sha in (new_sha, old_sha)):
        raise NotFound("The stored file is missing.")
    old, new = blobs.get(old_sha), blobs.get(new_sha)
    status = "added" if old is None else "deleted" if new is None else "unchanged" if old == new else "modified"
    return VersionDiff(path=path, status=status, diff=diffing.unified_diff(old, new, path))
