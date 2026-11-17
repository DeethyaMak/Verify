"""Reading uploaded files into ProjectFile entries, shared by the review and project routes."""

from pathlib import PurePosixPath

from fastapi import HTTPException, UploadFile

from app.pipeline import ProjectFile


def normalize_path(raw: str) -> str | None:
    """Clean an uploaded filename into a safe relative path, or None if it can't be one."""
    path = PurePosixPath(raw.replace("\\", "/").strip())
    if path.is_absolute() or not path.parts or ".." in path.parts or ":" in path.parts[0]:
        return None
    return str(path)


def read_uploads(uploads: list[UploadFile], *, max_file_bytes: int, max_total_bytes: int) -> list[ProjectFile]:
    """A bad file (invalid or repeated path, too large, not UTF-8) becomes an entry with `error` set;
    only exceeding the whole upload's size fails the call."""
    project_files: list[ProjectFile] = []
    seen: set[str] = set()
    total_bytes = 0
    for upload in uploads:
        label = upload.filename or "(unnamed)"
        path = normalize_path(upload.filename or "")
        raw = upload.file.read(max_file_bytes + 1)
        total_bytes += min(len(raw), max_file_bytes)
        if total_bytes > max_total_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"Upload too large; limit is {max_total_bytes // 1024} KB in total.",
            )

        error = None
        if path is None:
            error = "Invalid file path."
        elif path in seen:
            error = "Duplicate path in upload."
        elif len(raw) > max_file_bytes:
            error = f"File too large; limit is {max_file_bytes // 1024} KB."
        source = ""
        if error is None:
            try:
                source = raw.decode("utf-8")
            except UnicodeDecodeError:
                error = "File must be UTF-8 text."

        if path is not None:
            seen.add(path)
        project_files.append(ProjectFile(path=path or label, source=source, error=error))
    return project_files
