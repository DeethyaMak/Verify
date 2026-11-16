"""A small in-memory stand-in for the Supabase client: enough of the query builder for the store code.
Embedded selects (`project:projects(name)`, `project_files(count)`) are not evaluated; tests put the
embedded values on the rows they seed."""

from __future__ import annotations

import json
import uuid
from types import SimpleNamespace

from postgrest.exceptions import APIError


def _rpc_error(code: str, message: str) -> APIError:
    return APIError({"code": code, "message": message, "details": None, "hint": None})


class FakeSupabase:
    def __init__(self):
        self.tables: dict[str, list[dict]] = {}
        self.queries: list[tuple[str, str, list]] = []  # (table, operation, filters)
        self.rpc_calls: list[tuple[str, dict]] = []
        self._ticks = 0

    def _now(self) -> str:
        """Strictly increasing timestamps, so ordering by created_at matches the order of writes."""
        self._ticks += 1
        return f"2026-01-01T{self._ticks // 3600:02d}:{self._ticks % 3600 // 60:02d}:{self._ticks % 60:02d}+00:00"

    def rpc(self, name: str, params: dict) -> "Rpc":
        return Rpc(self, name, params)

    def table(self, name: str) -> "Query":
        self.tables.setdefault(name, [])
        return Query(self, name)

    def seed(self, name: str, *rows: dict) -> None:
        self.tables.setdefault(name, []).extend(rows)

    # The Postgres functions behind versions (see the SQL that creates them); same checks, same effects.
    def _project(self, user_id, project_id):
        project = next((p for p in self.tables.get("projects", []) if p["id"] == project_id and p["user_id"] == user_id), None)
        if project is None:
            raise _rpc_error("VF404", "project_not_found")
        return project

    def _sync_working_copy(self, user_id, project_id, manifest, languages):
        blobs = {b["sha"]: b["content"] for b in self.tables.get("file_blobs", []) if b["user_id"] == user_id}
        files = [f for f in self.tables.get("project_files", []) if f["project_id"] == project_id]
        self.tables["project_files"] = [
            f for f in self.tables.get("project_files", []) if f["project_id"] != project_id or f["path"] in manifest
        ]
        for path, sha in manifest.items():
            existing = next((f for f in files if f["path"] == path and f in self.tables["project_files"]), None)
            fields = {"language": languages.get(path) or None, "content": blobs[sha], "content_hash": sha}
            if existing is None:
                self.tables["project_files"].append(
                    {"id": str(uuid.uuid4()), "project_id": project_id, "path": path, "updated_at": self._now(), **fields}
                )
            elif existing["content_hash"] != sha:
                existing.update({**fields, "updated_at": self._now()})

    def _rpc_commit_version(
        self, p_user_id, p_project_id, p_expected_head, p_source, p_message, p_manifest, p_changes, p_blobs,
        p_languages=None, p_analysis_id=None,
    ):
        project = self._project(p_user_id, p_project_id)
        if project.get("head_version_id") != p_expected_head:
            raise _rpc_error("VF409", "head_moved")
        if p_analysis_id and not any(a["id"] == p_analysis_id and a.get("user_id") == p_user_id for a in self.tables.get("analyses", [])):
            raise _rpc_error("VF404", "analysis_not_found")

        blobs = self.tables.setdefault("file_blobs", [])
        for blob in p_blobs:
            if not any(b["user_id"] == p_user_id and b["sha"] == blob["sha"] for b in blobs):
                blobs.append({"user_id": p_user_id, "sha": blob["sha"], "content": blob["content"]})
        if any(not any(b["user_id"] == p_user_id and b["sha"] == sha for b in blobs) for sha in p_manifest.values()):
            raise _rpc_error("VF400", "missing_blob")

        version = {
            "id": str(uuid.uuid4()),
            "project_id": p_project_id,
            "user_id": p_user_id,
            "parent_id": project.get("head_version_id"),
            "source": p_source,
            "message": p_message,
            "manifest": p_manifest,
            "changes": p_changes,
            "analysis_id": p_analysis_id,
            "created_at": self._now(),
        }
        self.tables.setdefault("project_versions", []).append(version)
        self._sync_working_copy(p_user_id, p_project_id, p_manifest, p_languages or {})
        project.update({"head_version_id": version["id"], "updated_at": self._now()})
        return version["id"]

    def _rpc_checkout_version(self, p_user_id, p_project_id, p_version_id, p_languages=None):
        project = self._project(p_user_id, p_project_id)
        version = next(
            (
                v for v in self.tables.get("project_versions", [])
                if v["id"] == p_version_id and v["project_id"] == p_project_id and v["user_id"] == p_user_id
            ),
            None,
        )
        if version is None:
            raise _rpc_error("VF404", "version_not_found")
        self._sync_working_copy(p_user_id, p_project_id, version["manifest"], p_languages or {})
        project.update({"head_version_id": version["id"], "updated_at": self._now()})
        return version["id"]


class Rpc:
    def __init__(self, db: FakeSupabase, name: str, params: dict):
        # The real client sends JSON, so anything that is not JSON-serializable must fail here too.
        self.db, self.name, self.params = db, name, json.loads(json.dumps(params))

    def execute(self):
        self.db.rpc_calls.append((self.name, self.params))
        return SimpleNamespace(data=getattr(self.db, f"_rpc_{self.name}")(**self.params))


class Query:
    def __init__(self, db: FakeSupabase, name: str):
        self.db, self.name = db, name
        self.op = "select"
        self.filters: list[tuple] = []
        self.payload = None
        self.on_conflict = None
        self.sort = None
        self.window = None
        self.count_mode = None
        self.columns = "*"

    # building
    def select(self, columns="*", count=None):
        self.columns, self.count_mode = columns, count
        return self

    def eq(self, column, value):
        self.filters.append(("eq", column, value))
        return self

    def is_(self, column, value):
        self.filters.append(("is", column, value))
        return self

    def in_(self, column, values):
        self.filters.append(("in", column, list(values)))
        return self

    def order(self, column, desc=False):
        self.sort = (column, desc)
        return self

    def range(self, start, end):
        self.window = (start, end + 1)
        return self

    def limit(self, n):
        self.window = (0, n)
        return self

    def insert(self, data):
        self.op, self.payload = "insert", data
        return self

    def upsert(self, data, on_conflict=None):
        self.op, self.payload, self.on_conflict = "upsert", data, on_conflict
        return self

    def update(self, data):
        self.op, self.payload = "update", data
        return self

    def delete(self):
        self.op = "delete"
        return self

    # running
    def _matches(self, row) -> bool:
        for kind, column, value in self.filters:
            if kind == "eq" and row.get(column) != value:
                return False
            if kind == "is" and row.get(column) is not None:
                return False
            if kind == "in" and row.get(column) not in value:
                return False
        return True

    def execute(self):
        rows = self.db.tables[self.name]
        self.db.queries.append((self.name, self.op, list(self.filters)))

        if self.op == "select":
            found = [dict(row) for row in rows if self._matches(row)]
            if self.sort:
                column, desc = self.sort
                found.sort(key=lambda row: row.get(column) or "", reverse=desc)
            self._embed(found)
            total = len(found)
            if self.window:
                found = found[self.window[0] : self.window[1]]
            return SimpleNamespace(data=found, count=total if self.count_mode else None)

        if self.op in ("insert", "upsert"):
            batch = self.payload if isinstance(self.payload, list) else [self.payload]
            saved = []
            for item in batch:
                row = {"id": str(uuid.uuid4()), "created_at": "2026-01-01T00:00:00+00:00", "updated_at": "2026-01-01T00:00:00+00:00", **item}
                if self.name in ("projects", "user_documents"):
                    self._check_unique_name(row)
                if self.op == "upsert":
                    keys = self.on_conflict.split(",")
                    same = next((r for r in rows if all(r.get(k) == row.get(k) for k in keys)), None)
                    if same:
                        same.update({k: v for k, v in row.items() if k not in ("id", "created_at")})
                        saved.append(dict(same))
                        continue
                rows.append(row)
                saved.append(dict(row))
            return SimpleNamespace(data=saved, count=None)

        if self.op == "update":
            changed = [row for row in rows if self._matches(row)]
            for row in changed:
                if self.name in ("projects", "user_documents") and "name" in self.payload:
                    self._check_unique_name({**row, **self.payload}, ignore=row)
                row.update(self.payload)
            return SimpleNamespace(data=[dict(row) for row in changed], count=None)

        removed = [row for row in rows if self._matches(row)]  # delete
        self.db.tables[self.name] = [row for row in rows if row not in removed]
        for row in removed:  # the cascades the real schema has
            if self.name == "projects":
                self.db.tables["project_files"] = [f for f in self.db.tables.get("project_files", []) if f["project_id"] != row["id"]]
                self.db.tables["project_versions"] = [v for v in self.db.tables.get("project_versions", []) if v["project_id"] != row["id"]]
                for analysis in self.db.tables.get("analyses", []):
                    if analysis.get("project_id") == row["id"]:
                        analysis["project_id"] = None
            if self.name == "analyses":
                self.db.tables["project_issues"] = [i for i in self.db.tables.get("project_issues", []) if i["analysis_id"] != row["id"]]
        return SimpleNamespace(data=removed, count=None)

    def _embed(self, found):
        """Fills in the embedded counts and names the real database would join in."""
        tables = self.db.tables
        for row in found:
            if "project_files(count)" in self.columns:
                row["project_files"] = [{"count": sum(f["project_id"] == row["id"] for f in tables.get("project_files", []))}]
            if "analyses(count)" in self.columns:
                row["analyses"] = [{"count": sum(a.get("project_id") == row["id"] for a in tables.get("analyses", []))}]
            if "projects(name)" in self.columns and row.get("project_id"):
                owner = next((p for p in tables.get("projects", []) if p["id"] == row["project_id"]), None)
                if owner:
                    row["project"] = {"name": owner["name"]}

    def _check_unique_name(self, row, ignore=None):
        for other in self.db.tables[self.name]:
            if other is ignore:
                continue
            if other["user_id"] == row["user_id"] and other["name"].strip().lower() == row["name"].strip().lower():
                raise APIError({"code": "23505", "message": "duplicate key value", "details": None, "hint": None})
