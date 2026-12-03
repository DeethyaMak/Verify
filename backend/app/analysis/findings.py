"""Project-level findings that come from the graph and the AST alone, with no model involved."""

from __future__ import annotations

from app.analysis.ast_parser import FunctionInfo
from app.analysis.relations import ParsedFile, ProjectGraph
from app.llm.schemas import ProjectIssue

_SEVERITY_ORDER = {"error": 0, "warning": 1, "info": 2}
_MAX_NAMED_IN_DUPLICATE = 4


def static_findings(graph: ProjectGraph, parsed_files: list[ParsedFile]) -> list[ProjectIssue]:
    findings = [*cycle_findings(graph), *unresolved_findings(graph), *duplicate_findings(parsed_files)]
    return sorted(findings, key=lambda f: (_SEVERITY_ORDER[f.severity.value], f.category.value, f.message))


def cycle_findings(graph: ProjectGraph) -> list[ProjectIssue]:
    findings = []
    language_of = {node.path: node.language for node in graph.nodes}
    for cycle in graph.cycles:
        names = " and ".join(cycle) if len(cycle) == 2 else ", ".join(cycle)
        if all(language_of.get(path) == "sql" for path in cycle):
            # SQL files "import" each other by using each other's tables and functions.
            findings.append(
                ProjectIssue(
                    severity="info",
                    category="dependencies",
                    message=f"{names} each use objects the other creates, so neither can be run first without the other.",
                    suggestion="Order the scripts so each object exists before it is used, or split the shared objects into their own script.",
                    files=list(cycle),
                    origin="static",
                    verification_status="verified",
                )
            )
            continue
        findings.append(
            ProjectIssue(
                severity="warning",
                category="dependencies",
                message=f"Circular import {'between' if len(cycle) == 2 else 'among'} {names}.",
                suggestion=(
                    "Break the cycle by moving the shared code into a third module, "
                    "or by importing lazily where it is used."
                ),
                files=list(cycle),
                origin="static",
                verification_status="verified",
            )
        )
    return findings


def unresolved_findings(graph: ProjectGraph) -> list[ProjectIssue]:
    findings = []
    for path, specifiers in graph.unresolved.items():
        listed = ", ".join(f"`{specifier}`" for specifier in specifiers)
        verb = "is" if len(specifiers) == 1 else "are"
        findings.append(
            ProjectIssue(
                severity="info",
                category="dependencies",
                message=f"`{path}` imports {listed}, which {verb} not among the uploaded files.",
                suggestion=(
                    "Upload the missing file so related code can be reviewed together, "
                    "or check that the import path is correct."
                ),
                files=[path],
                origin="static",
                verification_status="verified",
            )
        )
    return findings


def duplicate_findings(parsed_files: list[ParsedFile]) -> list[ProjectIssue]:
    """Functions in different files whose bodies are token-for-token identical."""
    by_hash: dict[str, list[tuple[str, FunctionInfo]]] = {}
    for parsed in sorted(parsed_files, key=lambda p: p.path):
        callables = [*parsed.summary.functions, *(m for c in parsed.summary.classes for m in c.methods)]
        for function in callables:
            if function.body_hash:
                by_hash.setdefault(function.body_hash, []).append((parsed.path, function))

    findings = []
    for group in by_hash.values():
        paths = sorted({path for path, _ in group})
        if len(paths) < 2:
            continue
        named = [f"`{fn.name}` in {path} (lines {fn.line_start}-{fn.line_end})" for path, fn in group]
        shown = ", ".join(named[:_MAX_NAMED_IN_DUPLICATE])
        extra = f" and {len(named) - _MAX_NAMED_IN_DUPLICATE} more" if len(named) > _MAX_NAMED_IN_DUPLICATE else ""
        findings.append(
            ProjectIssue(
                severity="info",
                category="duplication",
                message=f"Identical function bodies: {shown}{extra}.",
                suggestion="Extract the shared logic into one function and import it where it is needed.",
                files=paths,
                origin="static",
                verification_status="verified",
            )
        )
    return findings
