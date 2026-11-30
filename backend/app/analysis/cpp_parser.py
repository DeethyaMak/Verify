from __future__ import annotations

import tree_sitter_cpp as tscpp
from tree_sitter import Language, Node, Parser

from app.analysis.ast_parser import AstSummary, ClassInfo, FunctionInfo, ImportRef, body_hash, clean_text

_LANGUAGE = Language(tscpp.language())

_CLASS_TYPES = {"class_specifier", "struct_specifier", "union_specifier"}
_PARAM_TYPES = {"parameter_declaration", "optional_parameter_declaration", "variadic_parameter_declaration"}
_WRAPPERS = {"template_declaration", "linkage_specification"}  # `template <...> f()`, `extern "C" { ... }`


def syntax_errors(source: str) -> int:
    return int(Parser(_LANGUAGE).parse(source.encode()).root_node.has_error)


def parse(source: str) -> AstSummary:
    root = Parser(_LANGUAGE).parse(source.encode()).root_node

    functions: list[FunctionInfo] = []
    classes: list[ClassInfo] = []
    for node, anchor in _declarations(root):
        if node.type == "function_definition":
            functions.append(_function_info(node, anchor))
        elif node.type in _CLASS_TYPES and node.child_by_field_name("body") is not None:
            classes.append(_class_info(node, anchor))

    return AstSummary(
        total_lines=len(source.splitlines()),
        functions=functions,
        classes=classes,
        imports=_extract_includes(root),
        # What a header offers the files that include it.
        exports=list(dict.fromkeys([c.name for c in classes] + [f.name for f in functions if "::" not in f.name])),
    )


def _declarations(parent: Node):
    """Yield (declaration, anchor) for each function and type at file or namespace level, looking through
    `namespace`, `template<...>` and `extern "C"`. `anchor` is the node a preceding doc comment attaches to."""
    for child in parent.children:
        if child.type == "namespace_definition":
            body = child.child_by_field_name("body")
            if body is not None:
                yield from _declarations(body)
        elif child.type in _WRAPPERS:
            for node, _ in _declarations(child):
                yield node, child
        elif child.type in ("function_definition", *_CLASS_TYPES):
            yield child, child
        elif child.type in ("declaration_list", "field_declaration_list"):
            yield from _declarations(child)


# ---------------------------------------------------------------- functions and classes


def _function_declarator(node: Node) -> Node | None:
    """The `name(params)` part, looking through pointer and reference declarators (`int *f()`)."""
    declarator = node.child_by_field_name("declarator")
    while declarator is not None and declarator.type != "function_declarator":
        declarator = declarator.child_by_field_name("declarator")
    return declarator


def _function_info(node: Node, anchor: Node | None = None) -> FunctionInfo:
    declarator = _function_declarator(node)
    params = declarator.child_by_field_name("parameters") if declarator is not None else None
    param_nodes = _param_nodes(params)
    return FunctionInfo(
        name=_function_name(node, declarator),
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        arg_count=len(param_nodes),
        has_docstring=_has_doc_comment(anchor or node),
        complexity=_cyclomatic_complexity(node),
        max_nesting_depth=_max_nesting_depth(node),
        params=[clean_text(param.text) for param in param_nodes],
        returns=_return_type(node),  # None for constructors and destructors
        body_hash=body_hash(node),
    )


def _return_type(node: Node) -> str | None:
    """The declared type, with the `*` or `&` that `int *f()` hangs on the declarator."""
    returns = node.child_by_field_name("type")
    if returns is None:
        return None
    suffix = ""
    declarator = node.child_by_field_name("declarator")
    while declarator is not None and declarator.type in ("pointer_declarator", "reference_declarator"):
        suffix += "*" if declarator.type == "pointer_declarator" else "&"
        declarator = declarator.child_by_field_name("declarator") or next(
            (c for c in declarator.children if c.type.endswith("declarator")), None
        )
    return clean_text(returns.text) + suffix


def _function_name(node: Node, declarator: Node | None) -> str:
    name = declarator.child_by_field_name("declarator") if declarator is not None else None
    if name is not None:
        return clean_text(name.text)  # `add`, `Box::run`, `~Box`, `operator+`
    # `operator bool() const { ... }` has no function_declarator: take everything before the body.
    head = node.child_by_field_name("declarator") or node.children[0]
    return clean_text(head.text).split("(")[0].strip() or "<anonymous>"


def _param_nodes(params: Node | None) -> list[Node]:
    return [child for child in params.children if child.type in _PARAM_TYPES] if params is not None else []


def _class_info(node: Node, anchor: Node | None = None) -> ClassInfo:
    name_node = node.child_by_field_name("name")
    body = node.child_by_field_name("body")
    return ClassInfo(
        name=clean_text(name_node.text) if name_node is not None else "<anonymous>",
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        has_docstring=_has_doc_comment(anchor or node),
        methods=[
            _function_info(member, anchor_node)
            for member, anchor_node in _members(body)
        ],
        bases=_bases(node),
    )


def _members(body: Node | None):
    """Methods defined inside the class body (those only declared there have no body to measure)."""
    for child in (body.children if body is not None else []):
        if child.type == "function_definition":
            yield child, child
        elif child.type == "template_declaration":
            inner = next((c for c in child.children if c.type == "function_definition"), None)
            if inner is not None:
                yield inner, child


def _bases(node: Node) -> list[str]:
    clause = next((c for c in node.children if c.type == "base_class_clause"), None)
    if clause is None:
        return []
    return [clean_text(c.text) for c in clause.children if c.is_named and c.type != "access_specifier"]


def _has_doc_comment(node: Node) -> bool:
    previous = node.prev_sibling
    return (
        previous is not None
        and previous.type == "comment"
        and previous.text.startswith((b"/**", b"///", b"//!", b"/*!"))
    )


# ---------------------------------------------------------------- includes


def _extract_includes(root: Node) -> list[ImportRef]:
    """Only `#include "x.h"` (project headers). `#include <vector>` is the standard library or a package,
    which is never one of the uploaded files, so it is left out. Includes inside `#if` blocks count too."""
    refs = []
    stack = [root]
    while stack:
        node = stack.pop()
        if node.type == "preproc_include":
            path = node.child_by_field_name("path")
            if path is not None and path.type == "string_literal":
                refs.append(
                    ImportRef(
                        module=b"".join(c.text for c in path.children if c.type == "string_content").decode(),
                        is_relative=True,
                        kind="static",
                        line=node.start_point[0] + 1,
                    )
                )
            continue
        stack.extend(node.children)
    return sorted(refs, key=lambda ref: ref.line)


# ---------------------------------------------------------------- complexity


_DECISION_TYPES = {
    "if_statement", "for_statement", "for_range_loop", "while_statement", "do_statement",
    "catch_clause", "conditional_expression",
}
_LOGICAL_OPERATORS = {"&&", "||"}


def _is_decision(node: Node) -> bool:
    if node.type in _DECISION_TYPES:
        return True
    if node.type == "binary_expression":
        operator = node.child_by_field_name("operator")
        return operator is not None and operator.type in _LOGICAL_OPERATORS
    if node.type == "case_statement":  # each `case`; `default` is the fall-through, like `else`
        return not node.text.startswith(b"default")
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
    "if_statement", "for_statement", "for_range_loop", "while_statement", "do_statement",
    "switch_statement", "try_statement",
}


def _max_nesting_depth(node: Node, depth: int = 0) -> int:
    deepest = depth
    for child in node.children:
        # `else if` continues a chain; it is not another level of nesting.
        is_else_if = child.type == "if_statement" and node.type == "else_clause"
        child_depth = depth + 1 if child.type in _COMPOUND_TYPES and not is_else_if else depth
        deepest = max(deepest, _max_nesting_depth(child, child_depth))
    return deepest
