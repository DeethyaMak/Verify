from __future__ import annotations

import tree_sitter_javascript as tsjs
from tree_sitter import Language, Node, Parser

from app.analysis.ast_parser import AstSummary, ClassInfo, FunctionInfo, ImportRef, body_hash, clean_text

_LANGUAGE = Language(tsjs.language())


def syntax_errors(source: str) -> int:
    return int(Parser(_LANGUAGE).parse(source.encode()).root_node.has_error)


def parse(source: str) -> AstSummary:
    parser = Parser(_LANGUAGE)
    tree = parser.parse(source.encode())
    root = tree.root_node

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


_NAMED_DECLARATIONS = {
    "function_declaration", "generator_function_declaration", "class_declaration",
    "abstract_class_declaration", "interface_declaration", "type_alias_declaration", "enum_declaration",
}


def _declared_names(declaration: Node) -> list[str]:
    if declaration.type in _NAMED_DECLARATIONS:
        name = declaration.child_by_field_name("name")
        return [name.text.decode()] if name is not None else []
    if declaration.type in ("lexical_declaration", "variable_declaration"):
        names = (d.child_by_field_name("name") for d in declaration.children if d.type == "variable_declarator")
        return [n.text.decode() for n in names if n is not None and n.type == "identifier"]
    return []


def extract_exports(root: Node) -> tuple[list[str], str | None]:
    """(named exports, local name of the default export). ESM only; `module.exports` is not read."""
    names: list[str] = []
    default: str | None = None
    for statement in root.children:
        if statement.type != "export_statement":
            continue
        is_default = any(child.type == "default" for child in statement.children)
        declaration = statement.child_by_field_name("declaration")
        value = statement.child_by_field_name("value")

        if declaration is not None:
            declared = _declared_names(declaration)
            if is_default:
                default = declared[0] if declared else "<anonymous>"
            else:
                names.extend(declared)
        elif value is not None and is_default:
            default = value.text.decode() if value.type == "identifier" else "<anonymous>"
        else:  # `export { a, b as c }`, optionally `from "./x"`
            for clause in (c for c in statement.children if c.type == "export_clause"):
                for specifier in (c for c in clause.children if c.type == "export_specifier"):
                    name = specifier.child_by_field_name("name")
                    exported = specifier.child_by_field_name("alias") or name
                    if exported.text == b"default":
                        default = name.text.decode()
                    else:
                        names.append(exported.text.decode())
    return list(dict.fromkeys(names)), default


def param_texts(node: Node) -> list[str]:
    """Each parameter as written; `x => x` has one bare `parameter` instead of a list."""
    params = node.child_by_field_name("parameters")
    if params is not None:
        return [clean_text(c.text) for c in params.children if c.is_named and c.type != "comment"]
    single = node.child_by_field_name("parameter")
    return [clean_text(single.text)] if single is not None else []


def base_names(node: Node) -> list[str]:
    """`extends X` (JS) plus `extends X implements I, J` (TS)."""
    heritage = next((c for c in node.children if c.type == "class_heritage"), None)
    if heritage is None:
        return []
    names: list[str] = []
    for child in heritage.children:
        if child.type == "extends_clause":
            names += [clean_text(v.text) for v in child.children_by_field_name("value")]
        elif child.type == "implements_clause":
            names += [clean_text(c.text) for c in child.children if c.is_named]
        elif child.is_named:
            names.append(clean_text(child.text))
    return names


def extract_imports(root: Node) -> list[ImportRef]:
    """Static imports, re-exports, `require()` and `import()` calls anywhere in the tree."""
    found: list[tuple[tuple[int, int], ImportRef]] = []
    stack = [root]
    while stack:
        node = stack.pop()
        ref = _import_ref(node)
        if ref is not None:
            found.append((node.start_point, ref))
        stack.extend(node.children)
    found.sort(key=lambda item: item[0])
    return [ref for _, ref in found]


def _import_ref(node: Node) -> ImportRef | None:
    if node.type == "import_statement":
        require_clause = next((c for c in node.children if c.type == "import_require_clause"), None)
        if require_clause is not None:  # TypeScript: import x = require("./y")
            source = next((c for c in require_clause.children if c.type == "string"), None)
            return _make_ref(source, [], "require", node)
        return _make_ref(node.child_by_field_name("source"), _import_names(node), "static", node)
    if node.type == "export_statement" and node.child_by_field_name("source") is not None:
        return _make_ref(node.child_by_field_name("source"), _reexport_names(node), "reexport", node)
    if node.type == "call_expression":
        function = node.child_by_field_name("function")
        arguments = node.child_by_field_name("arguments")
        if function is None or arguments is None or not arguments.named_children:
            return None
        if function.type == "identifier" and function.text == b"require":
            return _make_ref(arguments.named_children[0], [], "require", node)
        if function.type == "import":
            return _make_ref(arguments.named_children[0], [], "dynamic", node)
    return None


def _make_ref(source_node: Node | None, names: list[str], kind: str, node: Node) -> ImportRef | None:
    # Only plain string specifiers can be resolved; `require(variable)` is skipped.
    if source_node is None or source_node.type != "string":
        return None
    module = b"".join(c.text for c in source_node.children if c.type == "string_fragment").decode()
    return ImportRef(
        module=module,
        names=names,
        is_relative=module.startswith("."),
        kind=kind,
        line=node.start_point[0] + 1,
    )


def _import_names(node: Node) -> list[str]:
    names: list[str] = []
    clause = next((c for c in node.children if c.type == "import_clause"), None)
    for child in (clause.children if clause is not None else []):
        if child.type == "identifier":
            names.append("default")
        elif child.type == "namespace_import":
            names.append("*")
        elif child.type == "named_imports":
            names.extend(
                spec.child_by_field_name("name").text.decode()
                for spec in child.children
                if spec.type == "import_specifier" and spec.child_by_field_name("name") is not None
            )
    return names


def _reexport_names(node: Node) -> list[str]:
    names: list[str] = []
    for child in node.children:
        if child.type in ("*", "namespace_export"):
            names.append("*")
        elif child.type == "export_clause":
            names.extend(
                spec.child_by_field_name("name").text.decode()
                for spec in child.children
                if spec.type == "export_specifier" and spec.child_by_field_name("name") is not None
            )
    return names


FUNCTION_TYPES = {
    "function_declaration", "generator_function_declaration",
    "function_expression", "generator_function", "arrow_function",
}
_FUNCTION_VALUE_TYPES = {"function_expression", "generator_function", "arrow_function"}
_CLASS_TYPES = {"class_declaration"}


def top_level_declarations(root: Node):
    """Yield (function_or_class, anchor, name) for each top-level declaration.

    Unwraps `export`, and for `const f = () => {}` / `const f = function () {}` yields the function
    with the binding's name. `anchor` is the statement a preceding JSDoc comment attaches to;
    `name` is None when the node carries its own name."""
    for statement in root.children:
        node = statement
        if statement.type == "export_statement":
            node = statement.child_by_field_name("declaration") or statement.child_by_field_name("value")
            if node is None:
                continue
        if node.type in ("lexical_declaration", "variable_declaration"):
            for declarator in node.children:
                if declarator.type != "variable_declarator":
                    continue
                name_node = declarator.child_by_field_name("name")
                value = declarator.child_by_field_name("value")
                if (
                    name_node is not None and name_node.type == "identifier"
                    and value is not None and value.type in _FUNCTION_VALUE_TYPES
                ):
                    yield value, statement, name_node.text.decode()
        else:
            yield node, statement, None


def class_members(body: Node | None):
    """Yield (function, anchor, name) for methods and for class properties holding a function
    (`handle = () => {}`). `name` is None for methods, which carry their own."""
    for member in (body.children if body is not None else []):
        if member.type == "method_definition":
            yield member, member, None
        elif member.type in ("field_definition", "public_field_definition"):
            value = member.child_by_field_name("value")
            name_node = member.child_by_field_name("property") or member.child_by_field_name("name")
            if value is not None and value.type in _FUNCTION_VALUE_TYPES and name_node is not None:
                yield value, member, name_node.text.decode()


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


_PARAM_TYPES = {"identifier", "assignment_pattern", "rest_pattern", "object_pattern", "array_pattern"}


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
