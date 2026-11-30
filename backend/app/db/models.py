"""Response shapes for saved analyses and projects."""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.llm.project_context import ProjectContext
from app.llm.schemas import ProjectReviewResult

_CONTROL = re.compile(r"[\x00-\x1f\x7f]")


class AnalysisSummary(BaseModel):
    id: str
    created_at: str
    source_kind: str
    file_count: int
    project_id: str | None = None
    project_name: str | None = None
    primary_goal: str | None = None
    framework: str | None = None
    total_issues: int = 0
    failed_files: int = 0
    issues_by_severity: dict[str, int] = Field(default_factory=dict)


class AnalysisPage(BaseModel):
    items: list[AnalysisSummary]
    total: int


class SavedAnalysis(AnalysisSummary):
    result: ProjectReviewResult


class ProjectOut(BaseModel):
    id: str
    name: str
    primary_goal: str | None = None
    framework: str | None = None
    created_at: str
    updated_at: str
    file_count: int = 0
    analysis_count: int = 0
    head_version_id: str | None = None  # the version the project's files currently match


class ProjectFileInfo(BaseModel):
    path: str
    language: str | None = None
    size: int
    updated_at: str | None = None


class ProjectDetail(ProjectOut):
    files: list[ProjectFileInfo] = Field(default_factory=list)


class ProjectFileContent(BaseModel):
    path: str
    language: str | None = None
    content: str


class ProjectInput(BaseModel):
    """Create a project. The text fields are cleaned the same way the analysis context is."""

    name: str
    primary_goal: str | None = None
    framework: str | None = None

    def cleaned(self) -> ProjectContext:
        return ProjectContext(project_name=self.name, primary_goal=self.primary_goal, framework=self.framework)


class ProjectPatch(BaseModel):
    """Change a project. Fields left out stay as they are; an empty string clears a goal or framework."""

    name: str | None = None
    primary_goal: str | None = None
    framework: str | None = None


class RejectedFile(BaseModel):
    path: str
    error: str


class FilesSaved(BaseModel):
    files: list[ProjectFileInfo]
    rejected: list[RejectedFile] = Field(default_factory=list)


class VersionAnalysis(BaseModel):
    """The latest analysis that ran on a version."""

    id: str
    total_issues: int = 0
    created_at: str


class VersionNode(BaseModel):
    id: str
    parent_id: str | None = None
    source: str  # "upload" | "fix" | "manual"
    message: str
    created_at: str
    file_count: int
    files_changed: int
    added: int  # lines added, compared with the parent
    removed: int
    is_head: bool = False
    analysis: VersionAnalysis | None = None


class VersionTree(BaseModel):
    head_id: str | None = None
    versions: list[VersionNode]  # oldest first; every parent comes before its children


class VersionFile(BaseModel):
    path: str
    status: str  # "added" | "modified" | "deleted" | "unchanged", compared with the parent
    added: int = 0
    removed: int = 0
    size: int | None = None  # None for a file the version deleted


class VersionDetail(VersionNode):
    files: list[VersionFile]


class VersionDiff(BaseModel):
    path: str
    status: str
    diff: str


class CheckoutInput(BaseModel):
    version_id: str


# ---------------------------------------------------------------- fixes


class FixEdit(BaseModel):
    """Replace `original` with `replacement` in the file at `path`. `original` is copied from the file."""

    path: str = Field(min_length=1, max_length=500)
    original: str = Field(min_length=1, max_length=20_000)
    replacement: str = Field(max_length=20_000)
    line: int | None = Field(default=None, ge=1)  # where the finding was; settles identical matches


class FixSuggestRequest(BaseModel):
    """Which finding to find a fix for, as it was reported. With an `analysis_id` the fix is worked out from the
    text that saved analysis ran on; without one, from the project's file as it is now."""

    analysis_id: str | None = None
    path: str = Field(min_length=1, max_length=500)
    line: int = Field(ge=1)
    category: str = Field(max_length=100)
    message: str = Field(default="", max_length=5_000)
    severity: str = Field(default="warning", max_length=20)  # only used to tell the model how serious it was
    suggestion: str | None = Field(default=None, max_length=5_000)


class FixSuggestion(BaseModel):
    available: bool
    reason: str | None = None  # why there is no fix
    edit: FixEdit | None = None
    origin: str | None = None  # "static": from a check that needs no model; "llm": written by the model
    explanation: str | None = None


class FixIssueRef(BaseModel):
    """A reported finding, identified by where it is and what it says."""

    path: str = Field(min_length=1, max_length=500)
    line: int = Field(ge=1)
    category: str = Field(max_length=100)
    message: str = Field(default="", max_length=5_000)


class FixAllRequest(BaseModel):
    """The findings to gather fixes for: those of a saved analysis of the project, or the ones listed (which
    are fixed in the project's files as they are now). Send exactly one of the two."""

    analysis_id: str | None = None
    issues: list[FixIssueRef] | None = Field(default=None, max_length=300)

    @model_validator(mode="after")
    def _one_source(self):
        if (self.analysis_id is None) == (self.issues is None):
            raise ValueError("Send either analysis_id or issues, not both and not neither.")
        return self


class FixAll(BaseModel):
    """Every fix a saved analysis has that needs no model, ready to preview and apply together."""

    edits: list[FixEdit]


_Edits = Field(min_length=1, max_length=25)


class FixPreviewRequest(BaseModel):
    edits: list[FixEdit] = _Edits  # applied in order; later ones see the earlier ones' changes


class FixFilePreview(BaseModel):
    path: str
    diff: str
    added: int
    removed: int


class FixPreview(BaseModel):
    files: list[FixFilePreview]  # the files the edits change, in the order they were first edited
    added: int
    removed: int
    head_id: str | None = None  # the version this preview was made against; send it back when applying


class FixApplyRequest(BaseModel):
    edits: list[FixEdit] = _Edits
    expected_head: str | None = None  # `head_id` of the preview: refused if the project has moved on since
    message: str | None = Field(default=None, max_length=300)
    analysis_id: str | None = None  # the analysis the finding came from, recorded on the version


# ---------------------------------------------------------------- the user's documents

DocumentKind = Literal["standards", "rubric", "reference"]
MAX_DOCUMENT_NAME = 120


def document_name(value: object) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("must be text")
    text = " ".join(_CONTROL.sub(" ", value).replace("`", "'").replace('"', "'").split())
    return text[:MAX_DOCUMENT_NAME].rstrip() or None


class DocumentSummary(BaseModel):
    id: str
    name: str
    kind: DocumentKind
    filename: str | None = None  # the uploaded file's name; None for pasted text
    char_count: int
    created_at: str


class DocumentDetail(DocumentSummary):
    content: str


class DocumentTextInput(BaseModel):
    name: str
    kind: DocumentKind = "standards"
    text: str = Field(max_length=2_000_000)

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: object) -> str:
        cleaned = document_name(value)
        if cleaned is None:
            raise ValueError("A name is required.")
        return cleaned


class DocumentUpdate(BaseModel):
    name: str | None = None
    kind: DocumentKind | None = None

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: object) -> str | None:
        if value is None:
            return None
        cleaned = document_name(value)
        if cleaned is None:
            raise ValueError("A name is required.")
        return cleaned
