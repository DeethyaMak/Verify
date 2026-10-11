from app.analysis import javascript_parser


def function_names(source):
    summary = javascript_parser.parse(source)
    return [fn.name for fn in summary.functions]


def test_finds_plain_function():
    assert function_names("function add(a, b) { return a + b; }") == ["add"]


def test_finds_exported_function():
    source = "export function add(a, b) { return a + b; }"
    assert function_names(source) == ["add"]


def test_finds_export_default_function():
    source = "export default function main() { return 1; }"
    assert function_names(source) == ["main"]


def test_finds_arrow_function_assigned_to_const():
    source = "const double = (x) => x * 2;"
    assert function_names(source) == ["double"]


def test_finds_exported_arrow_function():
    source = "export const triple = x => { return x * 3; };"
    assert function_names(source) == ["triple"]


def test_finds_function_expression_assigned_to_variable():
    source = "var greet = function (name) { return 'hi ' + name; };"
    assert function_names(source) == ["greet"]


def test_ignores_plain_variables():
    source = "const limit = 10;\nlet name = 'verify';"
    assert function_names(source) == []


def test_arrow_function_details():
    source = (
        "const check = (a, b) => {\n"
        "  if (a && b) {\n"
        "    return true;\n"
        "  }\n"
        "  return false;\n"
        "};\n"
    )
    fn = javascript_parser.parse(source).functions[0]
    assert fn.arg_count == 2
    assert fn.line_start == 1
    assert fn.line_end == 6
    # 1 base path + 1 for the if + 1 for &&
    assert fn.complexity == 3


def test_finds_exported_class():
    source = "export class Cart { total() { return 0; } }"
    summary = javascript_parser.parse(source)
    assert [cls.name for cls in summary.classes] == ["Cart"]
    assert [m.name for m in summary.classes[0].methods] == ["total"]


def test_jsdoc_on_exported_function():
    source = "/** Adds two numbers. */\nexport function add(a, b) { return a + b; }"
    fn = javascript_parser.parse(source).functions[0]
    assert fn.has_docstring is True
