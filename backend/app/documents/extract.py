"""Plain text from an uploaded document. Files are untrusted, so parsing is bounded: PDFs are read up to a page
limit, and a Word file's unpacked size is checked before anything is opened."""

from __future__ import annotations

import io
import logging
import re
import zipfile
from pathlib import PurePosixPath

from app.db.errors import Invalid

logger = logging.getLogger(__name__)

TEXT_SUFFIXES = {".md", ".markdown", ".txt", ".text", ".rst"}
SUPPORTED = "Markdown, text, PDF or Word (.docx)"
_MAX_PDF_PAGES = 200
_MAX_UNPACKED_BYTES = 50 * 1024 * 1024  # what a .docx may expand to

_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def tidy(text: str) -> str:
    """One newline style, no control characters, no trailing spaces, and no runs of blank lines."""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = _CONTROL.sub("", text).replace(" ", " ")
    text = "\n".join(line.rstrip() for line in text.split("\n"))
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def extract_text(filename: str, raw: bytes) -> str:
    suffix = PurePosixPath(filename.replace("\\", "/")).suffix.lower()
    if suffix in TEXT_SUFFIXES:
        text = _decode(raw)
    elif suffix == ".pdf":
        text = _pdf_text(raw)
    elif suffix == ".docx":
        text = _docx_text(raw)
    else:
        raise Invalid(f"That file type is not supported. Use {SUPPORTED}, or paste the text instead.")
    text = tidy(text)
    if not text:
        raise Invalid("No text could be read from that file.")
    return text


def _decode(raw: bytes) -> str:
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise Invalid("The file must be UTF-8 text.") from None


def _pdf_text(raw: bytes) -> str:
    from pypdf import PdfReader
    from pypdf.errors import PyPdfError

    try:
        reader = PdfReader(io.BytesIO(raw))
        if reader.is_encrypted:
            raise Invalid("That PDF is password protected. Remove the password, or paste the text instead.")
        if len(reader.pages) > _MAX_PDF_PAGES:
            raise Invalid(f"That PDF has {len(reader.pages)} pages; the limit is {_MAX_PDF_PAGES}.")
        pages = [page.extract_text() or "" for page in reader.pages]
    except Invalid:
        raise
    except (PyPdfError, ValueError, KeyError, OSError, RecursionError):
        logger.info("A PDF could not be read", exc_info=True)
        raise Invalid("That PDF could not be read. Export it again, or paste the text instead.") from None
    text = "\n\n".join(pages)
    if not tidy(text):
        raise Invalid("That PDF has no selectable text (it may be a scan). Paste the text instead.")
    return text


def _docx_text(raw: bytes) -> str:
    from docx import Document
    from docx.table import Table

    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            if sum(info.file_size for info in archive.infolist()) > _MAX_UNPACKED_BYTES:
                raise Invalid("That Word file is too large once unpacked.")
        document = Document(io.BytesIO(raw))
        parts = []
        for block in document.iter_inner_content():  # paragraphs and tables, in the order they appear
            if isinstance(block, Table):
                for row in block.rows:
                    cells = []
                    for cell in row.cells:
                        if not cells or cell.text != cells[-1]:  # merged cells repeat their text
                            cells.append(cell.text.strip())
                    parts.append(" | ".join(cells))
            else:
                parts.append(block.text)
    except Invalid:
        raise
    except (zipfile.BadZipFile, KeyError, ValueError, OSError):
        logger.info("A Word file could not be read", exc_info=True)
        raise Invalid("That Word file could not be read. Save it as .docx, or paste the text instead.") from None
    return "\n".join(parts)
