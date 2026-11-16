from __future__ import annotations

import hashlib
from typing import Literal

import tree_sitter_python as tspython
from pydantic import BaseModel, Field
from tree_sitter import Language, Node, Parser

_LANGUAGE = Language(tspython.language())


class FunctionInfo(BaseModel):
    name: str
    line_start: int
    line_end: int
    arg_count: int
    has_docstring: bool
    complexity: int
    max_nesting_depth: int
    params: list[str] = Field(default_factory=list)  # each parameter as written, e.g. "x: int = 1"
    returns: str | None = None  # return annotation, when the language has one
    body_hash: str | None = None  # fingerprint of the body, for cross-file duplicate detection
    kind: str | None = None  # what sort of callable, where the language has several (SQL: "select", "procedure", ...)


class ClassInfo(BaseModel):
    name: str
    line_start: int
    line_end: int
    has_docstring: bool
    methods: list[FunctionInfo]
    bases: list[str] = Field(default_factory=list)  # superclasses (and implemented interfaces)
    kind: str | None = None  # what sort of type, where the language has several (SQL: "table", "view", "type")


class ImportRef(BaseModel):
    """One import of another module, shared by every language's parser."""

    module: str  # as written: "pkg.mod" (Python, without leading dots) or "./utils" (JS/TS)
    names: list[str] = Field(default_factory=list)  # imported names; "*" for wildcard/namespace
    level: int = 0  # Python relative-import depth (number of leading dots); 0 otherwise
    is_relative: bool = False
    kind: Literal["static", "reexport", "require", "dynamic"] = "static"
    line: int


class AstSummary(BaseModel):
    total_lines: int
    functions: list[FunctionInfo]
    classes: list[ClassInfo]
    imports: list[ImportRef] = Field(default_factory=list)
    exports: list[str] = Field(default_factory=list)  # names other files can import
    default_export: str | None = None  # local name of the default export (JS/TS)


def syntax_errors(source: str) -> int:
    """0 when the file parses cleanly, else 1. Used to refuse an edit that would break a working file."""
    return int(Parser(_LANGUAGE).parse(source.encode()).root_node.has_error)


def parse(source: str) -> AstSummary:
    parser = Parser(_LANGUAGE)
    tree = parser.parse(source.encode())
    root = tree.root_node

    top_level = [_unwrap_decorated(node) for node in root.children]
    functions = [
        _function_info(node)
        for node in top_level
        if node.type == "function_definition"
    ]
    classes = [
        _class_info(node)
        for node in top_level
        if node.type == "class_definition"
    ]
    return AstSummary(
        total_lines=len(source.splitlines()),
        functions=functions,
        classes=classes,
        imports=_extract_imports(root),
        exports=_extract_exports(top_level),
    )


def _unwrap_decorated(node: Node) -> Node:
    # `@decorator def f(): ...` is a decorated_definition wrapping the real definition.
    if node.type == "decorated_definition":
        return node.child_by_field_name("definition") or node
    return node


def _function_info(node: Node) -> FunctionInfo:
    name_node = node.child_by_field_name("name")
    params_node = node.child_by_field_name("parameters")
    body_node = node.child_by_field_name("body")
    return_node = node.child_by_field_name("return_type")

    return FunctionInfo(
        name=name_node.text.decode() if name_node else "<anonymous>",
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        arg_count=_count_params(params_node),
        has_docstring=_has_docstring(body_node),
        complexity=_cyclomatic_complexity(node),
        max_nesting_depth=_max_nesting_depth(node),
        params=_param_texts(params_node),
        returns=clean_text(return_node.text) if return_node is not None else None,
        body_hash=body_hash(node),
    )


def _class_info(node: Node) -> ClassInfo:
    name_node = node.child_by_field_name("name")
    body_node = node.child_by_field_name("body")

    members = [_unwrap_decorated(child) for child in (body_node.children if body_node else [])]
    methods = [_function_info(member) for member in members if member.type == "function_definition"]
    return ClassInfo(
        name=name_node.text.decode() if name_node else "<anonymous>",
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        has_docstring=_has_docstring(body_node),
        methods=methods,
        bases=_base_names(node),
    )


def clean_text(text: bytes) -> str:
    """Collapse whitespace so multi-line signatures read on one line."""
    return " ".join(text.decode().split())


def _param_texts(params_node: Node | None) -> list[str]:
    if params_node is None:
        return []
    return [clean_text(c.text) for c in params_node.children if c.is_named and c.type != "comment"]


def _base_names(node: Node) -> list[str]:
    superclasses = node.child_by_field_name("superclasses")
    if superclasses is None:
        return []
    # `class A(B, metaclass=M)`: keep the bases, not the keyword arguments.
    return [clean_text(c.text) for c in superclasses.children if c.is_named and c.type != "keyword_argument"]


def _extract_exports(top_level: list[Node]) -> list[str]:
    """Names another module can import: top-level defs and assignments, or `__all__` when present."""
    names: list[str] = []
    declared_all: list[str] | None = None
    for node in top_level:
        if node.type in ("function_definition", "class_definition"):
            name_node = node.child_by_field_name("name")
            if name_node is not None:
                names.append(name_node.text.decode())
        elif node.type == "expression_statement" and node.children and node.children[0].type == "assignment":
            assignment = node.children[0]
            left, right = assignment.child_by_field_name("left"), assignment.child_by_field_name("right")
            if left is None or left.type != "identifier":
                continue
            if left.text == b"__all__" and right is not None and right.type in ("list", "tuple"):
                declared_all = [
                    fragment.text.decode()
                    for string in right.children
                    if string.type == "string"
                    for fragment in string.children
                    if fragment.type == "string_content"
                ]
            else:
                names.append(left.text.decode())
    if declared_all is not None:
        return declared_all
    return [name for name in dict.fromkeys(names) if not name.startswith("_")]


_MIN_HASH_TOKENS = 25  # shorter bodies match by coincidence, so they get no fingerprint


def body_hash(node: Node) -> str | None:
    """Fingerprint of a function's body tokens, ignoring its name, comments and formatting."""
    tokens: list[bytes] = []
    stack = [node.child_by_field_name("body") or node]
    while stack:
        current = stack.pop()
        if current.type == "comment":
            continue
        if current.child_count == 0:
            tokens.append(current.text)
        else:
            stack.extend(reversed(current.children))
    if len(tokens) < _MIN_HASH_TOKENS:
        return None
    return hashlib.sha1(b" ".join(tokens)).hexdigest()[:16]


def _extract_imports(root: Node) -> list[ImportRef]:
    # Walk the whole tree: imports also appear in try/except, if TYPE_CHECKING, and function bodies.
    found: list[tuple[tuple[int, int], ImportRef]] = []
    stack = [root]
    while stack:
        node = stack.pop()
        if node.type == "import_statement":
            found.extend((node.start_point, ref) for ref in _plain_import_refs(node))
        elif node.type == "import_from_statement":
            found.append((node.start_point, _from_import_ref(node)))
        else:
            stack.extend(node.children)
    found.sort(key=lambda item: item[0])
    return [ref for _, ref in found]


def _plain_import_refs(node: Node) -> list[ImportRef]:
    # `import a, b as c` -> one ref per module.
    refs = []
    for child in node.children_by_field_name("name"):
        module_node = child.child_by_field_name("name") if child.type == "aliased_import" else child
        if module_node is not None:
            refs.append(ImportRef(module=module_node.text.decode(), line=node.start_point[0] + 1))
    return refs


def _from_import_ref(node: Node) -> ImportRef:
    module_node = node.child_by_field_name("module_name")
    module, level = "", 0
    if module_node is not None and module_node.type == "relative_import":
        prefix = next((c for c in module_node.children if c.type == "import_prefix"), None)
        level = len(prefix.text) if prefix is not None else 0
        dotted = next((c for c in module_node.children if c.type == "dotted_name"), None)
        module = dotted.text.decode() if dotted is not None else ""
    elif module_node is not None:
        module = module_node.text.decode()

    names = []
    for child in node.children:
        if child.type == "wildcard_import":
            names.append("*")
    for child in node.children_by_field_name("name"):
        original = child.child_by_field_name("name") if child.type == "aliased_import" else child
        if original is not None:
            names.append(original.text.decode())

    return ImportRef(
        module=module,
        names=names,
        level=level,
        is_relative=level > 0,
        line=node.start_point[0] + 1,
    )


_PARAM_TYPES = {
    "identifier", "typed_parameter", "default_parameter",
    "typed_default_parameter", "list_splat_pattern", "dictionary_splat_pattern",
}


def _count_params(params_node: Node | None) -> int:
    if params_node is None:
        return 0
    return sum(1 for c in params_node.children if c.type in _PARAM_TYPES)


def _has_docstring(body_node: Node | None) -> bool:
    if body_node is None or not body_node.children:
        return False
    first = body_node.children[0]
    return (
        first.type == "expression_statement"
        and bool(first.children)
        and first.children[0].type == "string"
    )


_DECISION_TYPES = {
    "if_statement", "elif_clause", "for_statement", "while_statement", "except_clause",
    "with_statement", "boolean_operator", "conditional_expression",
    "list_comprehension", "set_comprehension", "dictionary_comprehension",
    "generator_expression",
}


def _is_decision(node: Node) -> bool:
    if node.type in _DECISION_TYPES:
        return True
    if node.type == "case_clause":
        # A bare `case _:` is the default branch, like `default:` in a switch, so it adds no path.
        pattern = next((c for c in node.children if c.type == "case_pattern"), None)
        return pattern is None or pattern.text.strip() != b"_"
    return False


def _cyclomatic_complexity(node: Node) -> int:
    count = 1
    stack = [node]
    while stack:
        current = stack.pop()
        if _is_decision(current):
            count += 1
        stack.extend(current.children)
    return count


_COMPOUND_TYPES = {
    "if_statement", "for_statement", "while_statement",
    "with_statement", "try_statement", "match_statement",
}


def _max_nesting_depth(node: Node, depth: int = 0) -> int:
    deepest = depth
    for child in node.children:
        child_depth = depth + 1 if child.type in _COMPOUND_TYPES else depth
        deepest = max(deepest, _max_nesting_depth(child, child_depth))
    return deepest
