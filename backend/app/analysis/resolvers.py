"""Turns one import into the uploaded files it refers to. Each language has its own rules, so each has
its own resolver; registry.py says which language uses which. Pure functions: no file access.

A resolver gets the importing file's path, the import, and the set of uploaded paths, and returns
the uploaded files it refers to, each with the names taken from it. Imports of anything not uploaded
(packages, the standard library) resolve to nothing.
"""

from __future__ import annotations

from posixpath import dirname, join, normpath, splitext
from typing import Callable, Mapping, Sequence

from app.analysis.ast_parser import ImportRef

# A resolver maps one import to the uploaded files it refers to, each with the names taken from it.
# `exports` maps each uploaded path to the names it defines; only languages that link by name (SQL) read it.
Exports = Mapping[str, Sequence[str]]
Resolver = Callable[[str, ImportRef, set[str], Exports], list[tuple[str, list[str]]]]

_JS_EXTENSIONS = (".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts")
# TypeScript's ESM style writes `./x.js` for a file that is actually `x.ts`.
_ESM_SOURCE_EXTENSIONS = {".js": (".ts", ".tsx"), ".jsx": (".tsx",), ".mjs": (".mts",), ".cjs": (".cts",)}


def resolve_js(importer: str, ref: ImportRef, known: set[str], exports: Exports | None = None) -> list[tuple[str, list[str]]]:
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


def resolve_python(importer: str, ref: ImportRef, known: set[str], exports: Exports | None = None) -> list[tuple[str, list[str]]]:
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


def _java_file(importer: str, parts: list[str], known: set[str]) -> str | None:
    """The uploaded file that holds the class named by `parts` (`["com", "acme", "Foo"]`), whatever the
    source root is (`src/main/java/...`). With several matches, the one closest to the importer wins."""
    suffix = "/".join(parts) + ".java"
    matches = [path for path in known if path == suffix or path.endswith("/" + suffix)]
    return min(matches, key=lambda path: _closeness(importer, path)) if matches else None


def resolve_java(importer: str, ref: ImportRef, known: set[str], exports: Exports | None = None) -> list[tuple[str, list[str]]]:
    """`import a.b.C;` arrives as module `a.b`, names `[C]`; `import a.b.*;` as module `a.b`, names `[*]`;
    `import static a.b.C.m;` as module `a.b.C`, names `[m]`. A name is a class in the package, else a nested
    class or static member of the class that `module` names.

    Limit: classes in the same package need no import in Java, so those relations are not found."""
    package = ref.module.split(".") if ref.module else []
    targets: dict[str, list[str]] = {}

    for name in ref.names:
        if name == "*":
            enclosing = _java_file(importer, package, known) if package else None  # `import static a.b.C.*;`
            if enclosing:
                targets.setdefault(enclosing, []).append(name)
                continue
            folder = "/".join(package)
            for path in sorted(known):
                parent = dirname(path)
                if path.endswith(".java") and (parent == folder or parent.endswith("/" + folder)):
                    targets.setdefault(path, []).append(name)
            continue
        destination = _java_file(importer, [*package, name], known) or (
            _java_file(importer, package, known) if package else None
        )
        if destination:
            targets.setdefault(destination, []).append(name)
    return list(targets.items())


def resolve_cpp(importer: str, ref: ImportRef, known: set[str], exports: Exports | None = None) -> list[tuple[str, list[str]]]:
    """`#include "x/y.h"` is looked for next to the including file first (what the compiler does), then
    as a path from the project root, then under any include folder (`include/x/y.h`). With several
    matches, the one closest to the importer wins. `#include <...>` never reaches here.

    Limit: build-system include paths (-I flags) are unknown, so a header found only through one stays
    unresolved unless its path ends the same way."""
    if ref.module.startswith("/"):
        return []
    next_to_importer = normpath(join(dirname(importer), ref.module))
    for candidate in (next_to_importer, normpath(ref.module)):
        if candidate in known and not candidate.startswith(".."):
            return [(candidate, [])]
    matches = [path for path in known if path.endswith("/" + normpath(ref.module))]
    if not matches:
        return []
    return [(min(matches, key=lambda path: _closeness(importer, path)), [])]


def resolve_sql(importer: str, ref: ImportRef, known: set[str], exports: Exports | None = None) -> list[tuple[str, list[str]]]:
    """SQL files are linked by what they define and use, not by paths: a file that queries `orders` is related
    to the file that creates it. `ref.module` is the object's lower-case name. With several definitions
    (a table recreated in a later migration), the closest file to the importer wins."""
    name = ref.module.lower()
    definers = [
        path for path in known
        if path != importer and name in (exported.lower() for exported in (exports or {}).get(path, ()))
    ]
    if not definers:
        return []
    return [(min(definers, key=lambda path: _closeness(importer, path)), [name])]
