"""Import graph for a set of uploaded files.

Pure functions over already-parsed summaries: no file access, no LLM. Resolution only ever
matches imports against the uploaded paths, so an import of anything else is "external".
Known limits: alias imports (`@/x`, tsconfig `paths`) stay unresolved, and a partial upload
leaves imports of the missing files in `unresolved`.
"""

from __future__ import annotations

from dataclasses import dataclass
from posixpath import dirname, join, normpath, splitext
from typing import Callable, Literal

from pydantic import BaseModel, Field

from app.analysis.ast_parser import AstSummary, ImportRef

EdgeKind = Literal["static", "reexport", "require", "dynamic"]


@dataclass(frozen=True)
class ParsedFile:
    path: str  # normalized POSIX path, e.g. "src/utils.py"
    language: str
    summary: AstSummary


class IssueCounts(BaseModel):
    error: int = 0
    warning: int = 0
    info: int = 0


class GraphNode(BaseModel):
    path: str
    language: str
    line_count: int
    function_count: int  # top-level functions plus class methods
    class_count: int
    max_complexity: int  # highest cyclomatic complexity among those functions
    issue_counts: IssueCounts = Field(default_factory=IssueCounts)  # filled in once reviews finish


class GraphEdge(BaseModel):
    """`source` imports `target`."""

    source: str
    target: str
    kind: EdgeKind
    names: list[str] = Field(default_factory=list)
    line: int  # first line of the import


class RelatedRef(BaseModel):
    """A neighbour of one file in the graph, described from that file's point of view."""

    path: str
    direction: Literal["imports", "imported_by"]  # "imports": the file imports `path`
    names: list[str] = Field(default_factory=list)  # what is taken from the imported side


class ProjectGraph(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]
    cycles: list[list[str]]  # groups of files that (transitively) import each other
    clusters: list[list[str]]  # connected groups; a single-file cluster has no relations
    unresolved: dict[str, list[str]]  # path -> relative imports that matched no uploaded file


# A resolver maps one import to the uploaded files it refers to, each with the names taken from it.
Resolver = Callable[[str, ImportRef, set[str]], list[tuple[str, list[str]]]]

_JS_EXTENSIONS = (".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts")
# TypeScript's ESM style writes `./x.js` for a file that is actually `x.ts`.
_ESM_SOURCE_EXTENSIONS = {".js": (".ts", ".tsx"), ".jsx": (".tsx",), ".mjs": (".mts",), ".cjs": (".cts",)}


def _resolve_js(importer: str, ref: ImportRef, known: set[str]) -> list[tuple[str, list[str]]]:
    if not ref.is_relative:
        return []  # bare specifiers (`react`) are packages, not uploaded files

    base = normpath(join(dirname(importer), ref.module))
    if base == ".":
        base = ""
    if base == ".." or base.startswith("../"):
        return []  # points outside the upload

    candidates = [base]
    stem, extension = splitext(base)
    candidates += [stem + swap for swap in _ESM_SOURCE_EXTENSIONS.get(extension, ())]
    candidates += [base + extension for extension in _JS_EXTENSIONS]
    candidates += [join(base, "index" + extension) for extension in _JS_EXTENSIONS]

    target = next((candidate for candidate in candidates if candidate in known), None)
    return [(target, list(ref.names))] if target else []


def _join(*parts: str) -> str:
    return "/".join(part for part in parts if part)


def _python_module_file(stem: str, known: set[str]) -> str | None:
    """`pkg/mod` -> `pkg/mod.py` or `pkg/mod/__init__.py`, whichever was uploaded."""
    for candidate in (f"{stem}.py", _join(stem, "__init__.py")):
        if candidate and candidate in known:
            return candidate
    return None


def _python_candidate_stems(known: set[str]) -> set[str]:
    """Every path a dotted module could correspond to: module files, packages, and plain folders."""
    stems: set[str] = set()
    for path in known:
        if not path.endswith(".py"):
            continue
        stems.add(path[: -len("/__init__.py")] if path.endswith("/__init__.py") else path[: -len(".py")])
        parent = dirname(path)
        while parent:
            stems.add(parent)
            parent = dirname(parent)
    return stems


def _closeness(importer: str, stem: str) -> tuple[int, int, str]:
    """Sort key: share the longest folder prefix with the importer, then prefer the shorter path."""
    importer_dirs = dirname(importer).split("/") if dirname(importer) else []
    shared = 0
    for importer_part, stem_part in zip(importer_dirs, stem.split("/")):
        if importer_part != stem_part:
            break
        shared += 1
    return (-shared, len(stem), stem)


def _python_targets(stem: str, ref: ImportRef, known: set[str]) -> list[tuple[str, list[str]]]:
    """Files reached by importing module path `stem` (`from m import a, b` may reach submodules)."""
    module_file = _python_module_file(stem, known)
    if not ref.names:  # plain `import a.b`
        return [(module_file, [])] if module_file else []

    targets: dict[str, list[str]] = {}
    for name in ref.names:
        if name == "*":
            destination = module_file
        else:  # `from pkg import mod` may be a submodule, else a name defined in the package itself
            destination = _python_module_file(_join(stem, name), known) or module_file
        if destination:
            targets.setdefault(destination, []).append(name)
    return list(targets.items())


def _resolve_python(importer: str, ref: ImportRef, known: set[str]) -> list[tuple[str, list[str]]]:
    module_parts = ref.module.split(".") if ref.module else []

    if ref.level > 0:
        folders = dirname(importer).split("/") if dirname(importer) else []
        climb = ref.level - 1
        if climb > len(folders):
            return []  # `from ...x` reaching above the upload root
        return _python_targets(_join(*folders[: len(folders) - climb], *module_parts), ref, known)

    # Absolute: uploads have arbitrary roots, so match the dotted name as a path suffix.
    suffix = "/".join(module_parts)
    if not suffix:
        return []
    candidates = [stem for stem in _python_candidate_stems(known) if stem == suffix or stem.endswith("/" + suffix)]
    for stem in sorted(candidates, key=lambda candidate: _closeness(importer, candidate)):
        targets = _python_targets(stem, ref, known)
        if targets:
            return targets
    return []


_RESOLVERS: dict[str, Resolver] = {
    "python": _resolve_python,
    "javascript": _resolve_js,
    "typescript": _resolve_js,
}


def _specifier(ref: ImportRef) -> str:
    return "." * ref.level + ref.module if ref.level else ref.module


def _node(parsed: ParsedFile) -> GraphNode:
    summary = parsed.summary
    callables = [*summary.functions, *(method for cls in summary.classes for method in cls.methods)]
    return GraphNode(
        path=parsed.path,
        language=parsed.language,
        line_count=summary.total_lines,
        function_count=len(callables),
        class_count=len(summary.classes),
        max_complexity=max((fn.complexity for fn in callables), default=0),
    )


def build_graph(parsed_files: list[ParsedFile]) -> ProjectGraph:
    unique: dict[str, ParsedFile] = {}
    for parsed in parsed_files:
        unique.setdefault(parsed.path, parsed)  # the first file wins if a path repeats
    ordered = sorted(unique.values(), key=lambda parsed: parsed.path)
    known = {parsed.path for parsed in ordered}

    edges: dict[tuple[str, str, str], GraphEdge] = {}
    unresolved: dict[str, set[str]] = {}

    for parsed in ordered:
        resolver = _RESOLVERS.get(parsed.language)
        for ref in parsed.summary.imports:
            targets = resolver(parsed.path, ref, known) if resolver else []
            if not targets:
                if ref.is_relative:  # a missing sibling is worth reporting; a package (`react`) is not
                    unresolved.setdefault(parsed.path, set()).add(_specifier(ref))
                continue

            for target, names in targets:
                if target == parsed.path:
                    continue
                key = (parsed.path, target, ref.kind)
                existing = edges.get(key)
                if existing is None:
                    edges[key] = GraphEdge(
                        source=parsed.path, target=target, kind=ref.kind, names=list(dict.fromkeys(names)), line=ref.line
                    )
                else:
                    existing.names = list(dict.fromkeys([*existing.names, *names]))
                    existing.line = min(existing.line, ref.line)

    sorted_edges = sorted(edges.values(), key=lambda edge: (edge.source, edge.target, edge.kind))
    paths = sorted(known)
    return ProjectGraph(
        nodes=[_node(parsed) for parsed in ordered],
        edges=sorted_edges,
        cycles=_find_cycles(paths, sorted_edges),
        clusters=_find_clusters(paths, sorted_edges),
        unresolved={path: sorted(specs) for path, specs in sorted(unresolved.items())},
    )


def _find_cycles(paths: list[str], edges: list[GraphEdge]) -> list[list[str]]:
    """Strongly connected components with more than one file (Tarjan)."""
    graph: dict[str, list[str]] = {path: [] for path in paths}
    for edge in edges:
        graph[edge.source].append(edge.target)

    index_of: dict[str, int] = {}
    lowlink: dict[str, int] = {}
    on_stack: set[str] = set()
    stack: list[str] = []
    components: list[list[str]] = []

    def visit(node: str) -> None:
        index_of[node] = lowlink[node] = len(index_of)
        stack.append(node)
        on_stack.add(node)
        for neighbour in graph[node]:
            if neighbour not in index_of:
                visit(neighbour)
                lowlink[node] = min(lowlink[node], lowlink[neighbour])
            elif neighbour in on_stack:
                lowlink[node] = min(lowlink[node], index_of[neighbour])
        if lowlink[node] == index_of[node]:
            component = []
            while True:
                member = stack.pop()
                on_stack.discard(member)
                component.append(member)
                if member == node:
                    break
            if len(component) > 1:
                components.append(sorted(component))

    for path in paths:
        if path not in index_of:
            visit(path)
    return sorted(components)


def _find_clusters(paths: list[str], edges: list[GraphEdge]) -> list[list[str]]:
    """Connected groups when edges are treated as undirected; unrelated files form their own cluster."""
    parent = {path: path for path in paths}

    def find(path: str) -> str:
        while parent[path] != path:
            parent[path] = parent[parent[path]]
            path = parent[path]
        return path

    for edge in edges:
        parent[find(edge.source)] = find(edge.target)

    groups: dict[str, list[str]] = {}
    for path in paths:
        groups.setdefault(find(path), []).append(path)
    return sorted(sorted(group) for group in groups.values())

def related_files(graph: list[ProjectGraph] , path : list[str]) -> list[str]:
    """Return all files that are directly or indirectly related to the given file(s) in the graph."""
    if not graph or not path:
        return []

    # Build a mapping of each file to its related files (both incoming and outgoing edges)
    related_map: dict[str, set[str]] = {node.path: set() for node in graph.nodes}
    for edge in graph.edges:
        related_map[edge.source].add(edge.target)
        related_map[edge.target].add(edge.source)

    # Use a set to track visited files and a list to perform a breadth-first search
    visited: set[str] = set()
    queue: list[str] = list(path)

    while queue:
        current = queue.pop(0)
        if current not in visited:
            visited.add(current)
            queue.extend(related_map.get(current, []))

    return sorted(visited)


def related_files(graph: ProjectGraph, path: str) -> list[RelatedRef]:
    """Neighbours of `path`, most useful first: files it imports (what its calls rely on) before
    files that import it, then by how many names are shared, then by path."""
    merged: dict[tuple[str, str], list[str]] = {}
    for edge in graph.edges:
        if edge.source == path:
            merged.setdefault((edge.target, "imports"), []).extend(edge.names)
        elif edge.target == path:
            merged.setdefault((edge.source, "imported_by"), []).extend(edge.names)

    refs = [
        RelatedRef(path=other, direction=direction, names=list(dict.fromkeys(names)))
        for (other, direction), names in merged.items()
    ]
    refs.sort(key=lambda ref: (ref.direction != "imports", -max(1, len(ref.names)), ref.path))
    return refs
