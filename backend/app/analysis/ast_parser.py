from __future__ import annotations

import tree_sitter_python as tspython
from pydantic import BaseModel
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


class ClassInfo(BaseModel):
    name: str
    line_start: int
    line_end: int
    has_docstring: bool
    methods: list[FunctionInfo]


class AstSummary(BaseModel):
    total_lines: int
    functions: list[FunctionInfo]
    classes: list[ClassInfo]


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
    )


def _unwrap_decorated(node: Node) -> Node:
    """A def/class with @decorators is wrapped in a `decorated_definition` node.

    Return the real def/class inside it so decorated code isn't skipped.
    """
    if node.type == "decorated_definition":
        definition = node.child_by_field_name("definition")
        if definition is not None:
            return definition
    return node


def _function_info(node: Node) -> FunctionInfo:
    name_node = node.child_by_field_name("name")
    params_node = node.child_by_field_name("parameters")
    body_node = node.child_by_field_name("body")

    return FunctionInfo(
        name=name_node.text.decode() if name_node else "<anonymous>",
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        arg_count=_count_params(params_node),
        has_docstring=_has_docstring(body_node),
        complexity=_cyclomatic_complexity(node),
        max_nesting_depth=_max_nesting_depth(node),
    )


def _class_info(node: Node) -> ClassInfo:
    name_node = node.child_by_field_name("name")
    body_node = node.child_by_field_name("body")

    children = body_node.children if body_node else []
    methods = [
        _function_info(child)
        for child in (_unwrap_decorated(c) for c in children)
        if child.type == "function_definition"
    ]
    return ClassInfo(
        name=name_node.text.decode() if name_node else "<anonymous>",
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        has_docstring=_has_docstring(body_node),
        methods=methods,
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


def _cyclomatic_complexity(node: Node) -> int:
    count = 1
    stack = [node]
    while stack:
        current = stack.pop()
        if current.type in _DECISION_TYPES:
            count += 1
        stack.extend(current.children)
    return count


_COMPOUND_TYPES = {
    "if_statement", "for_statement", "while_statement",
    "with_statement", "try_statement",
}


def _max_nesting_depth(node: Node, depth: int = 0) -> int:
    deepest = depth
    for child in node.children:
        child_depth = depth + 1 if child.type in _COMPOUND_TYPES else depth
        deepest = max(deepest, _max_nesting_depth(child, child_depth))
    return deepest
