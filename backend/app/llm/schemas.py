from enum import Enum

from pydantic import BaseModel, Field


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


class Issue(BaseModel):
    line: int = Field(description="1-indexed line number the issue starts at")
    category: Category
    severity: Severity
    message: str = Field(description="What's wrong, in plain language")
    suggestion: str | None = Field(default=None, description="Concrete fix, if there is one")


class ReviewResult(BaseModel):
    issues: list[Issue]
    summary: str = Field(description="One or two sentence overall assessment")
