from fastapi import APIRouter, Depends, File, Form, Response, UploadFile

from app.auth import current_user
from app.config import MAX_DOCUMENT_BYTES
from app.db import documents
from app.db.errors import Invalid, TooLarge
from app.db.models import (
    DocumentDetail,
    DocumentKind,
    DocumentSummary,
    DocumentTextInput,
    DocumentUpdate,
    document_name,
)
from app.documents.extract import extract_text, tidy

router = APIRouter()


@router.get("/documents", response_model=list[DocumentSummary])
def list_documents(user_id: str = Depends(current_user)) -> list[DocumentSummary]:
    return documents.list_documents(user_id)


@router.post("/documents", response_model=DocumentSummary, status_code=201)
def upload_document(
    file: UploadFile = File(...),
    name: str | None = Form(default=None),
    kind: DocumentKind = Form(default="standards"),
    user_id: str = Depends(current_user),
) -> DocumentSummary:
    """Reads a Markdown, text, PDF or Word file and stores its text."""
    filename = file.filename or "document"
    raw = file.file.read(MAX_DOCUMENT_BYTES + 1)
    if len(raw) > MAX_DOCUMENT_BYTES:
        raise TooLarge(f"That file is too large; the limit is {MAX_DOCUMENT_BYTES // (1024 * 1024)} MB.")
    text = extract_text(filename, raw)
    stem = filename.replace("\\", "/").rsplit("/", 1)[-1].rsplit(".", 1)[0]
    chosen = document_name(name) or document_name(stem)
    if chosen is None:
        raise Invalid("A name is required.")
    return documents.create_document(user_id, name=chosen, kind=kind, text=text, filename=filename[:200])


@router.post("/documents/text", response_model=DocumentSummary, status_code=201)
def create_text_document(body: DocumentTextInput, user_id: str = Depends(current_user)) -> DocumentSummary:
    """Stores pasted text."""
    text = tidy(body.text)
    if not text:
        raise Invalid("There is no text to save.")
    return documents.create_document(user_id, name=body.name, kind=body.kind, text=text)


@router.get("/documents/{document_id}", response_model=DocumentDetail)
def get_document(document_id: str, user_id: str = Depends(current_user)) -> DocumentDetail:
    return documents.get_document(user_id, document_id)


@router.patch("/documents/{document_id}", response_model=DocumentSummary)
def update_document(document_id: str, body: DocumentUpdate, user_id: str = Depends(current_user)) -> DocumentSummary:
    return documents.update_document(user_id, document_id, body)


@router.delete("/documents/{document_id}", status_code=204)
def delete_document(document_id: str, user_id: str = Depends(current_user)) -> Response:
    documents.delete_document(user_id, document_id)
    return Response(status_code=204)
