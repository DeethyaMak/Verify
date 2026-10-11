from __future__ import annotations

import tree_sitter_javascript as tsjs
from tree_sitter import Language, Node, Parser

from app.analysis.ast_parser import AstSummary, ClassInfo, FunctionInfo

_LANGUAGE = Language(tsjs.language())


def parse(source: str) -> AstSummary:
    parser = Parser(_LANGUAGE)
    tree = parser.parse(source.encode())
    root = tree.root_node

    functions: list[FunctionInfo] = []
    classes: list[ClassInfo] = []
    for node in root.children:
        _collect_definitions(node, functions, classes)

    return AstSummary(
        total_lines=len(source.splitlines()),
        functions=functions,
        classes=classes,
    )


_FUNCTION_DECLARATION_TYPES = {"function_declaration", "generator_function_declaration"}
# Function values that can be assigned to a variable, e.g. `const f = () => {}`.
_FUNCTION_VALUE_TYPES = {"arrow_function", "function_expression", "function", "generator_function"}
_CLASS_DECLARATION_TYPES = {"class_declaration"}
_VARIABLE_DECLARATION_TYPES = {"lexical_declaration", "variable_declaration"}


def _collect_definitions(
    node: Node, functions: list[FunctionInfo], classes: list[ClassInfo]
) -> None:
    """Add any functions/classes defined by one top-level statement.

    Handles plain declarations, `export` / `export default`, and functions
    assigned to variables (`const f = () => {}`).
    """
    # `outer` is the full statement; it's where a JSDoc comment would sit.
    outer = node

    if node.type == "export_statement":
        declaration = node.child_by_field_name("declaration")
        if declaration is None:
            # `export default function () {}` / `export default () => {}`
            value = node.child_by_field_name("value")
            if value is not None and value.type in _FUNCTION_VALUE_TYPES:
                functions.append(_function_info(value, outer, name="default"))
            return
        node = declaration

    if node.type in _FUNCTION_DECLARATION_TYPES:
        functions.append(_function_info(node, outer))
    elif node.type in _CLASS_DECLARATION_TYPES:
        classes.append(_class_info(node, outer))
    elif node.type in _VARIABLE_DECLARATION_TYPES:
        for declarator in node.children:
            if declarator.type != "variable_declarator":
                continue
            value = declarator.child_by_field_name("value")
            if value is None or value.type not in _FUNCTION_VALUE_TYPES:
                continue
            name_node = declarator.child_by_field_name("name")
            name = name_node.text.decode() if name_node else "<anonymous>"
            functions.append(_function_info(value, outer, name=name))


def _function_info(
    node: Node, outer: Node | None = None, name: str | None = None
) -> FunctionInfo:
    if name is None:
        name_node = node.child_by_field_name("name")
        name = name_node.text.decode() if name_node else "<anonymous>"

    return FunctionInfo(
        name=name,
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        arg_count=_count_params(node),
        has_docstring=_has_jsdoc(outer or node),
        complexity=_cyclomatic_complexity(node),
        max_nesting_depth=_max_nesting_depth(node),
    )


def _class_info(node: Node, outer: Node | None = None) -> ClassInfo:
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
        has_docstring=_has_jsdoc(outer or node),
        methods=methods,
    )


_PARAM_TYPES = {"identifier", "assignment_pattern", "rest_pattern", "object_pattern", "array_pattern"}


def _count_params(function_node: Node) -> int:
    params_node = function_node.child_by_field_name("parameters")
    if params_node is None:
        # An arrow function with one unparenthesized parameter: `x => x * 2`
        return 1 if function_node.child_by_field_name("parameter") else 0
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
