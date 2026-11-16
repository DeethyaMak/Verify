from enum import Enum
from typing import Literal

import re

from pydantic import BaseModel, Field, field_validator

from app.analysis.relations import ProjectGraph, RelatedRef


class Severity(str, Enum):
    info = "info"
    warning = "warning"
    error = "error"


class Category(str, Enum):
    naming = "naming"
    complexity = "complexity"
    logic = "logic"
    style = "style"
    security = "security"
    performance = "performance"
    best_practice = "best_practice"


# Words a model uses for a category when the user's own documents name one the schema lacks (a standards document
# with a "Documentation" section invites category "documentation"). Mapped to the nearest category we keep.
_CATEGORY_ALIASES = {
    "naming_convention": "naming", "names": "naming", "name": "naming",
    "formatting": "style", "format": "style", "whitespace": "style", "readability": "style", "layout": "style",
    "complexity": "complexity", "structure": "complexity", "maintainability": "complexity",
    "vulnerability": "security", "secrets": "security",
}


def normalize_category(value: object) -> object:
    """A category the schema knows, whatever the model called it. Unknown words become `best_practice`, the
    catch-all, so one invented label does not fail the whole file's review."""
    if isinstance(value, Category):
        return value
    if not isinstance(value, str):
        return value
    key = re.sub(r"[\s\-/]+", "_", value.strip().lower())
    if key in Category.__members__:
        return key
    return _CATEGORY_ALIASES.get(key, "best_practice")


class IssueLocation(BaseModel):
    file: str = Field(description="Path of another file, copied exactly from the related files provided")
    line: int | None = Field(default=None, description="1-indexed line in that file, if known")


class Issue(BaseModel):
    line: int = Field(description="1-indexed line number the issue starts at")
    category: Category
    severity: Severity
    message: str = Field(description="What's wrong, in plain language")
    suggestion: str | None = Field(default=None, description="Concrete fix, if there is one")
    related_locations: list[IssueLocation] = Field(
        default_factory=list,
        description=(
            "Other files this issue involves. Leave empty unless the related files provided "
            "show the problem; never invent a path."
        ),
    )

    @field_validator("category", mode="before")
    @classmethod
    def _known_category(cls, value: object) -> object:
        return normalize_category(value)


class ReviewResult(BaseModel):
    issues: list[Issue]
    summary: str = Field(description="One or two sentence overall assessment")


class FileReview(BaseModel):
    """Outcome of reviewing one file of a project. A failure here never fails the whole project."""

    path: str
    language: str | None = None
    status: Literal["ok", "error"]
    error: str | None = None
    summary: str | None = None
    issues: list[Issue] = Field(default_factory=list)
    related: list[RelatedRef] = Field(default_factory=list)  # neighbours the review was given


class ProjectCategory(str, Enum):
    dependencies = "dependencies"
    duplication = "duplication"
    architecture = "architecture"
    consistency = "consistency"
    logic = "logic"
    security = "security"
    other = "other"


class ProjectIssueDraft(BaseModel):
    """A problem that spans files, as the model reports it."""

    severity: Severity
    category: ProjectCategory
    message: str = Field(description="What is wrong across these files, in plain language")
    suggestion: str | None = Field(default=None, description="Concrete fix, if there is one")
    files: list[str] = Field(description="Paths of the files involved, copied exactly from the input")


class ProjectIssue(ProjectIssueDraft):
    origin: Literal["static", "llm"]  # "static" findings come from the graph and AST, not the model


class ProjectPassResult(BaseModel):
    """What the project-level model call returns."""

    summary: str = Field(description="Two or three sentence assessment of the project as a whole")
    issues: list[ProjectIssueDraft]


class ProjectStats(BaseModel):
    total_files: int
    failed_files: int
    total_issues: int  # per-file issues plus project-level issues
    issues_by_severity: dict[str, int] = Field(default_factory=dict)
    issues_by_category: dict[str, int] = Field(default_factory=dict)


class ProjectFindings(BaseModel):
    summary: str | None = None  # only set when the project-level model call ran
    stats: ProjectStats
    issues: list[ProjectIssue] = Field(default_factory=list)


class ReferenceDocUsed(BaseModel):
    id: str
    name: str
    kind: str
    chars_used: int
    chars_total: int


class ReferenceUsed(BaseModel):
    """Which of the user's documents a review was judged against, and whether any had to be trimmed."""

    documents: list[ReferenceDocUsed]
    truncated: bool = False


class ProjectReviewResult(BaseModel):
    files: list[FileReview]
    reference: ReferenceUsed | None = None  # set when the review was judged against the user's documents
    graph: ProjectGraph | None = None  # import relations between the uploaded files
    project: ProjectFindings | None = None  # findings that span several files, plus totals
    analysis_id: str | None = None  # id of the saved analysis, when saving is configured and succeeded
