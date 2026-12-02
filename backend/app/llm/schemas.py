from enum import Enum
from typing import Annotated, Iterable, Literal

import re
from collections import Counter

from pydantic import (
    AliasChoices,
    BaseModel,
    ConfigDict,
    Field,
    WithJsonSchema,
    computed_field,
    field_validator,
)

from app.analysis.relations import ProjectGraph, RelatedRef


class Severity(str, Enum):
    info = "info"
    warning = "warning"
    error = "error"


class FindingCategory(str, Enum):
    """The one list of categories every finding uses, whichever step produced it (BE-RESULTS-04). These are ids;
    the frontend decides how to label them."""

    security = "security"
    performance = "performance"
    logic = "logic"
    complexity = "complexity"
    naming = "naming"
    style = "style"
    best_practice = "best_practice"
    dependencies = "dependencies"
    duplication = "duplication"
    architecture = "architecture"
    consistency = "consistency"
    other = "other"


# What each model call is asked to choose from. A reply using any other category on the list above is accepted too.
FILE_CATEGORIES = ("naming", "complexity", "logic", "style", "security", "performance", "best_practice")
PROJECT_CATEGORIES = ("dependencies", "duplication", "architecture", "consistency", "logic", "security", "other")

# Other words a model uses, mapped to the category that means the same. The documentation, type-hint and
# error-handling entries follow the prompt, which files those rules under best_practice.
_CATEGORY_ALIASES = {
    "naming_convention": "naming", "names": "naming", "name": "naming",
    "formatting": "style", "format": "style", "whitespace": "style", "readability": "style", "layout": "style",
    "structure": "complexity", "maintainability": "complexity",
    "vulnerability": "security", "secrets": "security",
    "best_practices": "best_practice", "documentation": "best_practice", "docs": "best_practice",
    "type_hints": "best_practice", "type_hint": "best_practice", "typing": "best_practice",
    "error_handling": "best_practice",
    "dependency": "dependencies", "duplicate": "duplication", "duplicated_code": "duplication",
}


def normalize_category(value: object) -> object:
    """A category from the list, whatever the model or an old record called it. Words it does not know become
    `other`, so one invented label neither fails a review nor reaches the frontend. Not text: left to be rejected."""
    if isinstance(value, FindingCategory):
        return value
    if not isinstance(value, str):
        return value
    key = re.sub(r"[\s\-/]+", "_", value.strip().lower())
    if key in FindingCategory.__members__:
        return key
    return _CATEGORY_ALIASES.get(key, "other")


def _offered(categories: tuple[str, ...]) -> WithJsonSchema:
    return WithJsonSchema({"type": "string", "enum": list(categories), "title": "Category"})


class VerificationStatus(str, Enum):
    """How well the backend could support a finding (BE-RESULTS-03). Decided in llm/verification.py, never by the
    model and never from severity."""

    verified = "verified"
    review = "review"
    unverified = "unverified"


def _verification_field() -> VerificationStatus:
    # Sent as `verificationStatus`; read under either name. The default is the cautious one.
    return Field(
        default=VerificationStatus.unverified,
        validation_alias=AliasChoices("verificationStatus", "verification_status"),
        serialization_alias="verificationStatus",
    )


class IssueLocation(BaseModel):
    file: str = Field(description="Path of another file, copied exactly from the related files provided")
    line: int | None = Field(default=None, description="1-indexed line in that file, if known")


# A finding in one file, as the model reports it. (A comment, because a docstring would be sent to the model.)
class IssueDraft(BaseModel):
    model_config = ConfigDict(title="Issue")

    line: int = Field(description="1-indexed line number the issue starts at")
    category: Annotated[FindingCategory, _offered(FILE_CATEGORIES)]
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


class Issue(IssueDraft):
    """A finding in one file, as it is returned and saved."""

    category: FindingCategory
    verification_status: VerificationStatus = _verification_field()


# What the model is asked to fill in for one file. It has no place to claim a finding is verified.
class ReviewDraft(BaseModel):
    model_config = ConfigDict(title="ReviewResult")

    issues: list[IssueDraft]
    summary: str = Field(description="One or two sentence overall assessment")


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


class ProjectIssueDraft(BaseModel):
    """A problem that spans files, as the model reports it."""

    severity: Severity
    category: Annotated[FindingCategory, _offered(PROJECT_CATEGORIES)]
    message: str = Field(description="What is wrong across these files, in plain language")
    suggestion: str | None = Field(default=None, description="Concrete fix, if there is one")
    files: list[str] = Field(description="Paths of the files involved, copied exactly from the input")

    @field_validator("category", mode="before")
    @classmethod
    def _known_category(cls, value: object) -> object:
        return normalize_category(value)


class ProjectIssue(ProjectIssueDraft):
    category: FindingCategory
    origin: Literal["static", "llm"]  # "static" findings come from the graph and AST, not the model
    verification_status: VerificationStatus = _verification_field()


class ProjectPassResult(BaseModel):
    """What the project-level model call returns."""

    summary: str = Field(description="Two or three sentence assessment of the project as a whole")
    issues: list[ProjectIssueDraft]


class ProjectStats(BaseModel):
    total_files: int
    failed_files: int
    total_issues: int  # per-file issues plus project-level issues
    issues_by_severity: dict[str, int] = Field(default_factory=dict)
    issues_by_category: dict[str, int] = Field(default_factory=dict)  # only categories that occur

    @field_validator("issues_by_category")
    @classmethod
    def _known_keys(cls, counts: dict[str, int]) -> dict[str, int]:
        """Stored totals are read back through here, so they too hold only categories from the list."""
        merged: Counter[str] = Counter()
        for category, count in counts.items():
            merged[FindingCategory(normalize_category(category)).value] += count
        return dict(merged)


class VerificationCounts(BaseModel):
    verified: int = 0
    review: int = 0
    unverified: int = 0


def count_verification(findings: Iterable[Issue | ProjectIssue]) -> VerificationCounts:
    return VerificationCounts(**Counter(finding.verification_status.value for finding in findings))


def count_categories(findings: Iterable[Issue | ProjectIssue]) -> dict[str, int]:
    """Every category, including those with none, so a chart needs no list of its own."""
    counts = Counter(finding.category.value for finding in findings)
    return {category.value: counts[category.value] for category in FindingCategory}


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

    def findings(self) -> list[Issue | ProjectIssue]:
        """Every finding returned: those in each file, then those spanning files."""
        in_files = [issue for review in self.files for issue in review.issues]
        return [*in_files, *(self.project.issues if self.project else [])]

    # Totals over exactly the findings in this response, so they always agree with it. Present with or without
    # `project`, which a single-file analysis does not have.
    @computed_field(alias="verificationCounts")
    @property
    def verification_counts(self) -> VerificationCounts:
        return count_verification(self.findings())

    @computed_field(alias="issuesByCategory")
    @property
    def issues_by_category(self) -> dict[str, int]:
        return count_categories(self.findings())
