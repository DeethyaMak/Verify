"""A small in-memory stand-in for the Supabase client: enough of the query builder for the store code.
Embedded selects (`project:projects(name)`, `project_files(count)`) are not evaluated; tests put the
embedded values on the rows they seed."""

from __future__ import annotations

import uuid
from types import SimpleNamespace

from postgrest.exceptions import APIError


class FakeSupabase:
    def __init__(self):
        self.tables: dict[str, list[dict]] = {}
        self.queries: list[tuple[str, str, list]] = []  # (table, operation, filters)

    def table(self, name: str) -> "Query":
        self.tables.setdefault(name, [])
        return Query(self, name)

    def seed(self, name: str, *rows: dict) -> None:
        self.tables.setdefault(name, []).extend(rows)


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
                if self.name == "projects":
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
                if self.name == "projects" and "name" in self.payload:
                    self._check_unique_name({**row, **self.payload}, ignore=row)
                row.update(self.payload)
            return SimpleNamespace(data=[dict(row) for row in changed], count=None)

        removed = [row for row in rows if self._matches(row)]  # delete
        self.db.tables[self.name] = [row for row in rows if row not in removed]
        for row in removed:  # the cascades the real schema has
            if self.name == "projects":
                self.db.tables["project_files"] = [f for f in self.db.tables.get("project_files", []) if f["project_id"] != row["id"]]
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
        for other in self.db.tables["projects"]:
            if other is ignore:
                continue
            if other["user_id"] == row["user_id"] and other["name"].strip().lower() == row["name"].strip().lower():
                raise APIError({"code": "23505", "message": "duplicate key value", "details": None, "hint": None})
