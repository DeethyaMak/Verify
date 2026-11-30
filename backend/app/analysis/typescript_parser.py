from __future__ import annotations

import tree_sitter_typescript as tsts
from tree_sitter import Language, Node, Parser

from app.analysis.ast_parser import AstSummary, ClassInfo, FunctionInfo, body_hash, clean_text
from app.analysis.javascript_parser import (
    FUNCTION_TYPES,
    base_names,
    class_members,
    extract_exports,
    extract_imports,
    param_texts,
    top_level_declarations,
)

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


def syntax_errors(source: str) -> int:
    return int(_parse_tree(source.encode()).root_node.has_error)


def parse(source: str) -> AstSummary:
    root = _parse_tree(source.encode()).root_node

    declarations = list(top_level_declarations(root))
    functions = [
        _function_info(node, anchor, name)
        for node, anchor, name in declarations
        if node.type in FUNCTION_TYPES
    ]
    classes = [
        _class_info(node, anchor)
        for node, anchor, _ in declarations
        if node.type in _CLASS_TYPES
    ]
    exports, default_export = extract_exports(root)
    return AstSummary(
        total_lines=len(source.splitlines()),
        functions=functions,
        classes=classes,
        imports=extract_imports(root),
        exports=exports,
        default_export=default_export,
    )


_CLASS_TYPES = {"class_declaration", "abstract_class_declaration"}


def _function_info(node: Node, anchor: Node | None = None, name: str | None = None) -> FunctionInfo:
    name_node = node.child_by_field_name("name")

    return FunctionInfo(
        name=name or (name_node.text.decode() if name_node else "<anonymous>"),
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        arg_count=_arg_count(node),
        has_docstring=_has_jsdoc(anchor or node),
        complexity=_cyclomatic_complexity(node),
        max_nesting_depth=_max_nesting_depth(node),
        params=param_texts(node),
        returns=_return_annotation(node),
        body_hash=body_hash(node),
    )


def _class_info(node: Node, anchor: Node | None = None) -> ClassInfo:
    name_node = node.child_by_field_name("name")
    body_node = node.child_by_field_name("body")

    methods = [_function_info(node, anchor, name) for node, anchor, name in class_members(body_node)]
    return ClassInfo(
        name=name_node.text.decode() if name_node else "<anonymous>",
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        has_docstring=_has_jsdoc(anchor or node),
        methods=methods,
        bases=base_names(node),
    )


def _return_annotation(node: Node) -> str | None:
    annotation = node.child_by_field_name("return_type")
    if annotation is None:
        return None
    text = clean_text(annotation.text)
    return text[1:].strip() if text.startswith(":") else text


_PARAM_TYPES = {"required_parameter", "optional_parameter"}


def _arg_count(node: Node) -> int:
    params_node = node.child_by_field_name("parameters")
    if params_node is not None:
        return _count_params(params_node)
    # `x => x` has a single bare `parameter` instead of a parameter list.
    return 1 if node.child_by_field_name("parameter") is not None else 0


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
