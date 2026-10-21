"""Response shapes for saved analyses and projects."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.llm.project_context import ProjectContext
from app.llm.schemas import ProjectReviewResult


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
