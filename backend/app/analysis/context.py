"""Builds the "related files" block that gives one file's review a view of its neighbours.

Pure and deterministic: it reads the import graph and the parsed summaries, never the model. For
files the reviewed file imports, it includes the signatures of what is imported and the source of
exactly those definitions. For files that import it, it includes a header and compact signatures.
Everything is capped by a character budget, and every code block is fenced safely.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass, field

from app.analysis.ast_parser import AstSummary, ClassInfo, FunctionInfo
from app.analysis.relations import ParsedFile, ProjectGraph, RelatedRef, related_files

_MAX_METHODS_SHOWN = 8
_MAX_FALLBACK_DEFINITIONS = 15
_MAX_NAMES_IN_HEADER = 8
_TRUNCATED_NOTE = "(Some related context was omitted to fit the size limit.)"


@dataclass(frozen=True)
class RelatedContext:
    text: str = ""  # the prompt block; empty when the file has no usable neighbours
    refs: list[RelatedRef] = field(default_factory=list)  # neighbours actually included, in order
    truncated: bool = False

    @property
    def files(self) -> set[str]:
        return {ref.path for ref in self.refs}


@dataclass(frozen=True)
class _Definition:
    name: str
    signature: str
    start: int
    end: int


@dataclass
class _Block:
    ref: RelatedRef
    header: str
    signatures: str
    slices: list[str]


def build_related_context(
    path: str,
    graph: ProjectGraph,
    parsed_by_path: Mapping[str, ParsedFile],
    sources: Mapping[str, str],
    *,
    max_chars: int,
    max_files: int,
    max_slice_lines: int = 60,
) -> RelatedContext:
    refs = [ref for ref in related_files(graph, path) if ref.path in parsed_by_path][:max_files]
    if not refs:
        return RelatedContext()

    blocks = [_block(ref, parsed_by_path[ref.path], sources.get(ref.path), max_slice_lines) for ref in refs]

    # Pass 1: header and signatures for as many neighbours as fit, best-ranked first.
    remaining = max_chars - len(_TRUNCATED_NOTE)
    kept: list[_Block] = []
    truncated = False
    for block in blocks:
        fixed = block.header + block.signatures
        if len(fixed) > remaining:
            truncated = True
            # Keep the best neighbour's header at least, so the model knows it exists. Signatures are
            # all-or-nothing: cutting a fenced block in half would swallow the rest of the prompt.
            if not kept and len(block.header) <= remaining:
                kept.append(_Block(block.ref, block.header, "", []))
            break
        kept.append(block)
        remaining -= len(fixed)

    # Pass 2: the source of imported definitions, in the same order, while budget remains.
    for block in kept:
        fitting = []
        for piece in block.slices:
            if len(piece) <= remaining:
                fitting.append(piece)
                remaining -= len(piece)
            else:
                truncated = True
        block.slices = fitting

    truncated = truncated or any(len(block.slices) < len(original.slices) for block, original in zip(kept, blocks))
    parts = [block.header + block.signatures + "".join(block.slices) for block in kept]
    if truncated:
        parts.append(_TRUNCATED_NOTE)
    return RelatedContext(text="\n".join(parts).strip(), refs=[block.ref for block in kept], truncated=truncated)


def _block(ref: RelatedRef, parsed: ParsedFile, source: str | None, max_slice_lines: int) -> _Block:
    summary = parsed.summary
    if ref.direction == "imports":
        definitions = _imported_definitions(summary, parsed.language, ref.names)
        header = f"### {ref.path} (imported by this file{_names(ref.names)})\n"
        slices = _slices(definitions, source, max_slice_lines) if source else []
    else:
        definitions = _all_definitions(summary, parsed.language)[:_MAX_FALLBACK_DEFINITIONS]
        header = f"### {ref.path} (imports this file{_names(ref.names, 'uses')})\n"
        slices = []

    signatures = "\n".join(definition.signature for definition in definitions)
    fenced = f"{_fence(signatures)}{parsed.language}\n{signatures}\n{_fence(signatures)}\n" if signatures else ""
    return _Block(ref, header, fenced, slices)


def _names(names: list[str], verb: str = "taking") -> str:
    if not names:
        return ""
    shown = ", ".join(names[:_MAX_NAMES_IN_HEADER])
    more = f", +{len(names) - _MAX_NAMES_IN_HEADER} more" if len(names) > _MAX_NAMES_IN_HEADER else ""
    return f"; {verb}: {shown}{more}"


def _fence(code: str) -> str:
    """A backtick fence longer than any run inside `code`, so a file cannot close it early."""
    longest = max((len(run) for run in re.findall(r"`+", code)), default=0)
    return "`" * max(3, longest + 1)


def _slices(definitions: list[_Definition], source: str, max_slice_lines: int) -> list[str]:
    lines = source.splitlines()
    pieces = []
    for definition in definitions:
        body = lines[definition.start - 1 : definition.end]
        note = ""
        if len(body) > max_slice_lines:
            body, note = body[:max_slice_lines], "\n... (definition truncated)"
        code = "\n".join(body) + note
        pieces.append(
            f"Source of `{definition.name}` (lines {definition.start}-{definition.end}):\n"
            f"{_fence(code)}\n{code}\n{_fence(code)}\n"
        )
    return pieces


def _imported_definitions(summary: AstSummary, language: str, names: list[str]) -> list[_Definition]:
    by_name = {definition.name: definition for definition in _all_definitions(summary, language)}
    wanted: list[str] = []
    for name in names:
        if name == "default" and summary.default_export:
            wanted.append(summary.default_export)
        elif name == "*":
            wanted.extend(summary.exports)
        else:
            wanted.append(name)

    found = [by_name[name] for name in dict.fromkeys(wanted) if name in by_name]
    # Nothing matched (e.g. only constants were imported): fall back to the file's public surface.
    return found or [by_name[name] for name in summary.exports if name in by_name][:_MAX_FALLBACK_DEFINITIONS]


def _all_definitions(summary: AstSummary, language: str) -> list[_Definition]:
    definitions = [_function_definition(fn, language) for fn in summary.functions]
    definitions += [_class_definition(cls, language) for cls in summary.classes]
    return definitions


def _function_definition(fn: FunctionInfo, language: str, indent: str = "") -> _Definition:
    params = ", ".join(fn.params)
    if language == "sql":
        if fn.kind in ("function", "procedure", "trigger"):
            signature = f"{indent}CREATE {fn.kind.upper()} {fn.name}({params})" + (f" RETURNS {fn.returns}" if fn.returns else "")
        else:
            signature = f"{indent}{fn.name}"  # a query: "SELECT orders"
    elif language == "python":
        signature = f"{indent}def {fn.name}({params})" + (f" -> {fn.returns}" if fn.returns else "")
    else:
        signature = f"{indent}function {fn.name}({params})" + (f": {fn.returns}" if fn.returns else "")
    return _Definition(fn.name, signature, fn.line_start, fn.line_end)


def _class_definition(cls: ClassInfo, language: str) -> _Definition:
    bases = ", ".join(cls.bases)
    if language == "sql":
        return _Definition(cls.name, f"CREATE {(cls.kind or 'object').upper()} {cls.name}", cls.line_start, cls.line_end)
    if language == "python":
        header = f"class {cls.name}" + (f"({bases})" if bases else "")
    else:
        header = f"class {cls.name}" + (f" extends/implements {bases}" if bases else "")

    public = [m for m in cls.methods if not m.name.startswith("_") or m.name in ("__init__", "constructor")]
    lines = [header] + [_function_definition(m, language, "    ").signature for m in public[:_MAX_METHODS_SHOWN]]
    if len(public) > _MAX_METHODS_SHOWN:
        lines.append(f"    ... and {len(public) - _MAX_METHODS_SHOWN} more methods")
    return _Definition(cls.name, "\n".join(lines), cls.line_start, cls.line_end)
