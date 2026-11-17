from __future__ import annotations

import tree_sitter_java as tsj
from tree_sitter import Language, Node, Parser

from app.analysis.ast_parser import AstSummary, ClassInfo, FunctionInfo, ImportRef, body_hash, clean_text

_LANGUAGE = Language(tsj.language())

_TYPE_DECLARATIONS = {"class_declaration", "interface_declaration", "enum_declaration", "record_declaration"}
_METHOD_DECLARATIONS = {"method_declaration", "constructor_declaration", "compact_constructor_declaration"}
_BODY_TYPES = {"class_body", "interface_body", "enum_body", "enum_body_declarations"}


def syntax_errors(source: str) -> int:
    return int(Parser(_LANGUAGE).parse(source.encode()).root_node.has_error)


def parse(source: str) -> AstSummary:
    root = Parser(_LANGUAGE).parse(source.encode()).root_node

    classes = [info for node in root.children if node.type in _TYPE_DECLARATIONS for info in _class_infos(node)]
    return AstSummary(
        total_lines=len(source.splitlines()),
        functions=[],  # Java has no top-level functions; every method belongs to a type
        classes=classes,
        imports=_extract_imports(root),
        exports=[name for node in root.children if node.type in _TYPE_DECLARATIONS if (name := _name(node))],
    )


def _name(node: Node) -> str | None:
    name_node = node.child_by_field_name("name")
    return name_node.text.decode() if name_node is not None else None


# ---------------------------------------------------------------- types and methods


def _class_infos(node: Node, outer: str | None = None) -> list[ClassInfo]:
    """The type itself, then each type nested inside it (named `Outer.Inner`)."""
    name = f"{outer}.{_name(node) or '<anonymous>'}" if outer else (_name(node) or "<anonymous>")
    members = _members(node.child_by_field_name("body"))

    own = ClassInfo(
        name=name,
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        has_docstring=_has_javadoc(node),
        methods=[_function_info(member) for member in members if member.type in _METHOD_DECLARATIONS],
        bases=_bases(node),
    )
    nested = [info for member in members if member.type in _TYPE_DECLARATIONS for info in _class_infos(member, name)]
    return [own, *nested]


def _members(body: Node | None) -> list[Node]:
    """Members of a type body. An enum keeps its methods one level down, after the constants."""
    if body is None:
        return []
    members: list[Node] = []
    for child in body.children:
        if child.type == "enum_body_declarations":
            members += child.children
        else:
            members.append(child)
    return members


def _function_info(node: Node) -> FunctionInfo:
    params = node.child_by_field_name("parameters")
    returns = node.child_by_field_name("type")
    return FunctionInfo(
        name=_name(node) or "<anonymous>",
        line_start=node.start_point[0] + 1,
        line_end=node.end_point[0] + 1,
        arg_count=len(_param_nodes(params)),
        has_docstring=_has_javadoc(node),
        complexity=_cyclomatic_complexity(node),
        max_nesting_depth=_max_nesting_depth(node),
        params=[clean_text(param.text) for param in _param_nodes(params)],
        returns=clean_text(returns.text) if returns is not None else None,  # None for constructors
        body_hash=body_hash(node),
    )


def _param_nodes(params: Node | None) -> list[Node]:
    if params is None:
        return []
    return [child for child in params.children if child.type in ("formal_parameter", "spread_parameter")]


def _bases(node: Node) -> list[str]:
    """`extends` and `implements` types, whichever the kind of type uses."""
    names: list[str] = []
    for child in node.children:
        if child.type in ("superclass", "super_interfaces", "extends_interfaces"):
            for part in child.children:
                if part.type == "type_list":
                    names += [clean_text(t.text) for t in part.children if t.is_named]
                elif part.is_named:
                    names.append(clean_text(part.text))
    return names


def _has_javadoc(node: Node) -> bool:
    previous = node.prev_sibling
    return previous is not None and previous.type == "block_comment" and previous.text.startswith(b"/**")


# ---------------------------------------------------------------- imports


def _extract_imports(root: Node) -> list[ImportRef]:
    """`import a.b.C;` -> module `a.b`, names [C]. `import a.b.*;` -> module `a.b`, names [*].
    `import static a.b.C.m;` -> module `a.b.C`, names [m]. Java has no relative imports."""
    refs = []
    for node in root.children:
        if node.type != "import_declaration":
            continue
        path = next((child for child in node.children if child.type in ("scoped_identifier", "identifier")), None)
        if path is None:
            continue
        dotted = path.text.decode()
        if any(child.type == "asterisk" for child in node.children):
            module, names = dotted, ["*"]
        else:
            module, _, last = dotted.rpartition(".")
            names = [last]
        refs.append(ImportRef(module=module, names=names, kind="static", line=node.start_point[0] + 1))
    return refs


# ---------------------------------------------------------------- complexity


_DECISION_TYPES = {
    "if_statement", "for_statement", "enhanced_for_statement", "while_statement", "do_statement",
    "catch_clause", "ternary_expression",
}
_LOGICAL_OPERATORS = {"&&", "||"}


def _is_decision(node: Node) -> bool:
    if node.type in _DECISION_TYPES:
        return True
    if node.type == "binary_expression":
        operator = node.child_by_field_name("operator")
        return operator is not None and operator.type in _LOGICAL_OPERATORS
    if node.type == "switch_label":  # each `case`; `default` is the fall-through, like `else`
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
    "if_statement", "for_statement", "enhanced_for_statement", "while_statement", "do_statement",
    "switch_expression", "try_statement", "try_with_resources_statement", "synchronized_statement",
}


def _max_nesting_depth(node: Node, depth: int = 0) -> int:
    deepest = depth
    for child in node.children:
        # `else if` continues a chain; it is not another level of nesting.
        is_else_if = (
            child.type == "if_statement"
            and node.type == "if_statement"
            and node.child_by_field_name("alternative") == child
        )
        child_depth = depth + 1 if child.type in _COMPOUND_TYPES and not is_else_if else depth
        deepest = max(deepest, _max_nesting_depth(child, child_depth))
    return deepest
