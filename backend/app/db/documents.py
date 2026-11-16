"""A user's own documents (coding standards, a grading rubric): stored as extracted text, and offered to a
review as material to judge the code by. Every query is limited to `user_id`; another user's document looks
exactly like one that does not exist."""

from __future__ import annotations

from typing import Any

from postgrest.exceptions import APIError

from app.config import MAX_DOCUMENT_CHARS, MAX_DOCUMENTS, MAX_DOCUMENTS_PER_REVIEW
from app.db import store
from app.db.errors import Conflict, Invalid, NotFound, TooLarge
from app.db.models import DocumentDetail, DocumentSummary, DocumentUpdate
from app.llm.reference import ReferenceDoc, ReferenceSet

_UNIQUE_VIOLATION = "23505"
_SUMMARY_COLUMNS = "id, name, kind, filename, char_count, created_at"


def _taken(name: str) -> Conflict:
    return Conflict(f'You already have a document called "{name}". Choose another name.')


def _summary(row: dict[str, Any]) -> DocumentSummary:
    return DocumentSummary(**{key: row.get(key) for key in DocumentSummary.model_fields})


def list_documents(user_id: str) -> list[DocumentSummary]:
    rows = store.client().table("user_documents").select(_SUMMARY_COLUMNS).eq("user_id", user_id).order("created_at", desc=True).execute().data
    return [_summary(row) for row in rows]


def _row(user_id: str, document_id: str, columns: str) -> dict[str, Any]:
    found = (
        store.client()
        .table("user_documents")
        .select(columns)
        .eq("id", store.valid_id(document_id))
        .eq("user_id", user_id)
        .limit(1)
        .execute()
        .data
    )
    if not found:
        raise NotFound("Document not found.")
    return found[0]


def get_document(user_id: str, document_id: str) -> DocumentDetail:
    row = _row(user_id, document_id, f"{_SUMMARY_COLUMNS}, content")
    return DocumentDetail(**_summary(row).model_dump(), content=row["content"])


def create_document(user_id: str, *, name: str, kind: str, text: str, filename: str | None = None) -> DocumentSummary:
    if len(text) > MAX_DOCUMENT_CHARS:
        raise TooLarge(
            f"That document has {len(text):,} characters; the limit is {MAX_DOCUMENT_CHARS:,}. "
            "Add the parts that matter as separate documents."
        )
    existing = list_documents(user_id)
    if len(existing) >= MAX_DOCUMENTS:
        raise Invalid(f"You can keep up to {MAX_DOCUMENTS} documents. Delete one to add another.")
    if any(doc.name.lower() == name.lower() for doc in existing):
        raise _taken(name)

    row = {"user_id": user_id, "name": name, "kind": kind, "filename": filename, "content": text, "char_count": len(text)}
    try:
        created = store.client().table("user_documents").insert(row).execute().data[0]
    except APIError as exc:
        if exc.code == _UNIQUE_VIOLATION:
            raise _taken(name) from None
        raise
    return _summary(created)


def update_document(user_id: str, document_id: str, changes: DocumentUpdate) -> DocumentSummary:
    row = _row(user_id, document_id, _SUMMARY_COLUMNS)
    fields = changes.model_dump(exclude_none=True)
    if not fields:
        return _summary(row)
    try:
        updated = store.client().table("user_documents").update(fields).eq("id", row["id"]).eq("user_id", user_id).execute().data
    except APIError as exc:
        if exc.code == _UNIQUE_VIOLATION:
            raise _taken(fields.get("name", "")) from None
        raise
    return _summary({**row, **(updated[0] if updated else fields)})


def delete_document(user_id: str, document_id: str) -> None:
    row = _row(user_id, document_id, "id")
    store.client().table("user_documents").delete().eq("id", row["id"]).eq("user_id", user_id).execute()


def load_reference(user_id: str, document_ids: list[str]) -> ReferenceSet:
    """The documents a review is to be judged against, in the order chosen. Raises when one is not the caller's."""
    ids = list(dict.fromkeys(store.valid_id(value) for value in document_ids))
    if len(ids) > MAX_DOCUMENTS_PER_REVIEW:
        raise Invalid(f"Choose at most {MAX_DOCUMENTS_PER_REVIEW} documents for one analysis.")
    rows = store.client().table("user_documents").select("id, name, kind, content").eq("user_id", user_id).in_("id", ids).execute().data
    by_id = {row["id"]: row for row in rows}
    if any(value not in by_id for value in ids):
        raise NotFound("One of the selected documents no longer exists. Reload the page and choose again.")
    return ReferenceSet([ReferenceDoc(id=i, name=by_id[i]["name"], kind=by_id[i]["kind"], text=by_id[i]["content"]) for i in ids])
