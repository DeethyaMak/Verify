from __future__ import annotations

import tree_sitter_typescript as tsts
from tree_sitter import Language, Node, Parser

from app.analysis.ast_parser import AstSummary, ClassInfo, FunctionInfo

_TS_PARSER = Parser(Language(tsts.language_typescript()))
_TSX_PARSER = Parser(Language(tsts.language_tsx()))


def _parse_tree(source: bytes):
    # The TS grammar can't parse JSX; retry with the TSX grammar so .tsx files work too.
    tree = _TS_PARSER.parse(source)
    if tree.root_node.has_error:
        tsx_tree = _TSX_PARSER.parse(source)
        if not tsx_tree.root_node.has_error:
            return tsx_tree
    return tree


def parse(source: str) -> AstSummary:
    root = _parse_tree(source.encode()).root_node

    functions = [
        _function_info(node)
        for node in root.children
        if node.type == "function_declaration"
    ]
    classes = [
        _class_info(node)
        for node in root.children
        if node.type == "class_declaration"
    ]
    return AstSummary(
        total_lines=len(source.splitlines()),
        functions=functions,
        classes=classes,
    )


def _function_info(node: Node) -> FunctionInfo:
    name_node = node.child_by_field_name("name")
    params_node = node.child_by_field_name("parameters")

    return FunctionInfo(
        name=name_node.text.decode() if name_node else "<anonymous>",
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        arg_count=_count_params(params_node),
        has_docstring=_has_jsdoc(node),
        complexity=_cyclomatic_complexity(node),
        max_nesting_depth=_max_nesting_depth(node),
    )


def _class_info(node: Node) -> ClassInfo:
    name_node = node.child_by_field_name("name")
    body_node = node.child_by_field_name("body")

    methods = [
        _function_info(child)
        for child in (body_node.children if body_node else [])
        if child.type == "method_definition"
    ]
    return ClassInfo(
        name=name_node.text.decode() if name_node else "<anonymous>",
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        has_docstring=_has_jsdoc(node),
        methods=methods,
    )


_PARAM_TYPES = {"required_parameter", "optional_parameter"}


def _count_params(params_node: Node | None) -> int:
    if params_node is None:
        return 0
    return sum(1 for c in params_node.children if c.type in _PARAM_TYPES)


def _has_jsdoc(node: Node) -> bool:
    prev = node.prev_sibling
    return prev is not None and prev.type == "comment" and prev.text.startswith(b"/**")


_DECISION_TYPES = {
    "if_statement", "for_statement", "for_in_statement", "while_statement",
    "do_statement", "switch_case", "catch_clause", "ternary_expression",
}
_LOGICAL_OPERATORS = {"&&", "||"}


def _cyclomatic_complexity(node: Node) -> int:
    count = 1
    stack = [node]
    while stack:
        current = stack.pop()
        if current.type in _DECISION_TYPES:
            count += 1
        elif current.type == "binary_expression":
            operator = current.child_by_field_name("operator")
            if operator is not None and operator.type in _LOGICAL_OPERATORS:
                count += 1
        stack.extend(current.children)
    return count


_COMPOUND_TYPES = {
    "if_statement", "for_statement", "for_in_statement", "while_statement",
    "do_statement", "switch_statement", "try_statement",
}


def _max_nesting_depth(node: Node, depth: int = 0) -> int:
    deepest = depth
    for child in node.children:
        child_depth = depth + 1 if child.type in _COMPOUND_TYPES else depth
        deepest = max(deepest, _max_nesting_depth(child, child_depth))
    return deepest
