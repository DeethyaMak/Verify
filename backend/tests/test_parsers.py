from app.analysis.registry import parse


def refs(source: str, language: str):
    return [(r.module, r.names, r.level, r.kind, r.line) for r in parse(source, language).imports]


def test_python_imports_cover_all_forms():
    source = """\
from __future__ import annotations
import os, numpy as np
from .utils import helper
from ..pkg.mod import (
    a,
    b as c,
)
from . import x
from m import *
"""
    assert refs(source, "python") == [
        ("os", [], 0, "static", 2),
        ("numpy", [], 0, "static", 2),
        ("utils", ["helper"], 1, "static", 3),
        ("pkg.mod", ["a", "b"], 2, "static", 4),
        ("", ["x"], 1, "static", 8),
        ("m", ["*"], 0, "static", 9),
    ]


def test_python_imports_found_outside_top_level():
    source = """\
try:
    import ujson as json
except ImportError:
    import json

def f():
    import lazy_mod
"""
    assert [r[0] for r in refs(source, "python")] == ["ujson", "json", "lazy_mod"]


def test_python_relative_flag():
    imports = parse("from .a import b\nimport c\n", "python").imports
    assert [i.is_relative for i in imports] == [True, False]


def test_javascript_imports_cover_all_kinds():
    source = """\
import d, { a, b as c } from "./a";
import * as ns from "./ns";
import "./side";
export { b } from "./b";
export * from "./all";
const x = require("./c");
const skipped = require(somePath);
async function f() { await import("./dyn"); }
"""
    assert refs(source, "javascript") == [
        ("./a", ["default", "a", "b"], 0, "static", 1),
        ("./ns", ["*"], 0, "static", 2),
        ("./side", [], 0, "static", 3),
        ("./b", ["b"], 0, "reexport", 4),
        ("./all", ["*"], 0, "reexport", 5),
        ("./c", [], 0, "require", 6),
        ("./dyn", [], 0, "dynamic", 8),
    ]


def test_javascript_relative_flag():
    imports = parse('import a from "./a";\nimport r from "react";\n', "javascript").imports
    assert [i.is_relative for i in imports] == [True, False]


def test_python_decorated_definitions_are_found():
    source = """\
@router.get("/x")
def route(a):
    return a

@dataclass
class Point:
    @property
    def norm(self):
        return 1

    @staticmethod
    def make():
        return 2

    def plain(self):
        return 3
"""
    summary = parse(source, "python")
    assert [f.name for f in summary.functions] == ["route"]
    assert [c.name for c in summary.classes] == ["Point"]
    assert [m.name for m in summary.classes[0].methods] == ["norm", "make", "plain"]


def test_python_elif_adds_to_complexity():
    source = """\
def chain(v):
    if v == 1:
        return 1
    elif v == 2:
        return 2
    elif v == 3:
        return 3
    else:
        return 0
"""
    function = parse(source, "python").functions[0]
    assert function.complexity == 4
    assert function.max_nesting_depth == 1


def test_python_match_cases_count_but_wildcard_does_not():
    source = """\
def matcher(v):
    match v:
        case 1:
            return 1
        case 2:
            return 2
        case _:
            return 0
"""
    function = parse(source, "python").functions[0]
    assert function.complexity == 3
    assert function.max_nesting_depth == 1


def test_javascript_exported_declarations_are_found():
    source = """\
/** doc */
export function a(x) { if (x) { return 1 } return 2 }
export async function b() {}
export default class K { m() { return 1 } }
export class L {}
export default function () {}
function* gen() {}
function plain(x) { return x }
"""
    summary = parse(source, "javascript")
    assert [f.name for f in summary.functions] == ["a", "b", "<anonymous>", "gen", "plain"]
    assert summary.functions[0].complexity == 2
    assert summary.functions[0].has_docstring is True  # JSDoc sits before `export`, not the function
    assert summary.functions[1].has_docstring is False
    assert [(c.name, [m.name for m in c.methods]) for c in summary.classes] == [("K", ["m"]), ("L", [])]


def test_typescript_exported_declarations_are_found():
    source = """\
/** doc */
export function a(x: number) { if (x) { return 1 } return 2 }
export abstract class B { m() { return 1 } }
export default class K { n() { return 2 } }
export interface I { x: number }
function plain(x: number) { return x }
"""
    summary = parse(source, "typescript")
    assert [f.name for f in summary.functions] == ["a", "plain"]
    assert summary.functions[0].has_docstring is True
    assert [(c.name, [m.name for m in c.methods]) for c in summary.classes] == [("B", ["m"]), ("K", ["n"])]


def test_typescript_exported_tsx_component_is_found():
    source = """\
export function App(props: { n: number }) {
  if (props.n > 1) { return <div>{props.n}</div>; }
  return <span />;
}
"""
    summary = parse(source, "typescript")
    assert [(f.name, f.complexity) for f in summary.functions] == [("App", 2)]


def test_typescript_imports_cover_ts_only_forms():
    source = """\
import type { T2 } from "./t";
import { type U, V } from "./uv";
import q = require("./q");
export type { T3 } from "./t3";
import r from "react";
"""
    assert refs(source, "typescript") == [
        ("./t", ["T2"], 0, "static", 1),
        ("./uv", ["U", "V"], 0, "static", 2),
        ("./q", [], 0, "require", 3),
        ("./t3", ["T3"], 0, "reexport", 4),
        ("react", ["default"], 0, "static", 5),
    ]


def test_javascript_arrow_and_function_expression_bindings_are_found():
    source = """\
/** documented */
export const a = async (x, y) => { if (x && y) { return 1 } return 2 }, b = function g(z) { return z };
var c = n => n ? 1 : 2;
const notFn = 5;
const wrapped = useCallback(() => 1, []);
export default () => 1;
"""
    functions = parse(source, "javascript").functions
    assert [(f.name, f.arg_count, f.complexity) for f in functions] == [
        ("a", 2, 3),  # base + if + &&
        ("b", 1, 1),  # named after the binding, not the inner `g`
        ("c", 1, 2),  # `n => ...` has a single bare parameter
        ("<anonymous>", 0, 1),
    ]
    assert functions[0].has_docstring is True  # JSDoc attaches to the export statement
    assert functions[2].has_docstring is False


def test_javascript_class_property_functions_are_methods():
    source = """\
class K {
  /** field doc */
  handle = () => { if (this.x) { return 1 } return 2 };
  static s = (q) => q;
  count = 5;
  m() {}
}
"""
    methods = parse(source, "javascript").classes[0].methods
    assert [(m.name, m.arg_count, m.complexity, m.has_docstring) for m in methods] == [
        ("handle", 0, 2, True),
        ("s", 1, 1, False),
        ("m", 0, 1, False),
    ]


def test_typescript_arrow_bindings_and_class_properties():
    source = """\
export const App: React.FC<P> = (props: P): JSX.Element => { if (props.n) { return <div/> } return <span/> };
const add = (a: number, b?: number) => a + (b ?? 0);
class K { handle = (e: Event) => 1; private p = () => 2; m(): void {} }
"""
    summary = parse(source, "typescript")
    assert [(f.name, f.arg_count, f.complexity) for f in summary.functions] == [("App", 1, 2), ("add", 2, 1)]
    assert [(m.name, m.arg_count) for m in summary.classes[0].methods] == [("handle", 1), ("p", 0), ("m", 0)]


# ---------------------------------------------------------------- signatures, bases, exports, fingerprints


def test_python_params_returns_bases_and_exports():
    source = """\
MAX = 10
_private = 1

@decorator
def route(a: int, b: str = "x", *args, **kw) -> dict:
    return {}

class Child(Base, mixins.Mixin, metaclass=Meta):
    def m(self,
          x: int,
          *, flag=False) -> None:
        pass
"""
    summary = parse(source, "python")
    route = summary.functions[0]
    assert route.params == ["a: int", 'b: str = "x"', "*args", "**kw"]
    assert route.returns == "dict"
    method = summary.classes[0].methods[0]
    assert method.params == ["self", "x: int", "*", "flag=False"]  # a multi-line signature on one line
    assert method.returns == "None"
    assert summary.classes[0].bases == ["Base", "mixins.Mixin"]  # the metaclass keyword is not a base
    assert summary.exports == ["MAX", "route", "Child"]  # private names are not exported
    assert summary.default_export is None


def test_python_dunder_all_overrides_the_public_names():
    source = "__all__ = ['a', 'b']\ndef a(): pass\ndef b(): pass\ndef c(): pass\n"

    assert parse(source, "python").exports == ["a", "b"]


def test_javascript_params_bases_and_exports():
    source = """\
export function a(x, y) { return 1 }
export default class K extends B.C { m(q) {} }
export const arrow = (n) => n, other = n => n;
export { a as alias, K as default };
export { r } from "./r";
function priv() {}
"""
    summary = parse(source, "javascript")
    assert [(f.name, f.params) for f in summary.functions] == [
        ("a", ["x", "y"]), ("arrow", ["n"]), ("other", ["n"]), ("priv", []),
    ]
    assert [(c.name, c.bases) for c in summary.classes] == [("K", ["B.C"])]
    assert summary.classes[0].methods[0].params == ["q"]
    assert summary.exports == ["a", "arrow", "other", "alias", "r"]
    assert summary.default_export == "K"
    assert all(f.returns is None for f in summary.functions)  # JavaScript has no return annotations


def test_javascript_default_export_forms():
    assert parse("export default function named() {}", "javascript").default_export == "named"
    assert parse("export default function () {}", "javascript").default_export == "<anonymous>"
    assert parse("const x = 1;\nexport default x;", "javascript").default_export == "x"
    assert parse("export default () => 1;", "javascript").default_export == "<anonymous>"


def test_typescript_signatures_types_bases_and_exports():
    source = """\
export function f(a: number, b?: string): Promise<void> { return null as any }
export interface Foo { x: number }
export type Bar = string;
export enum E { A }
export abstract class A<T> extends B<T> implements I, J { m(x: number): string { return "" } }
const g = (x: number): number => x;
export default g;
"""
    summary = parse(source, "typescript")
    f, g = summary.functions
    assert (f.params, f.returns) == (["a: number", "b?: string"], "Promise<void>")
    assert (g.params, g.returns) == (["x: number"], "number")
    assert summary.classes[0].bases == ["B", "I", "J"]  # extends and implements
    assert (summary.classes[0].methods[0].params, summary.classes[0].methods[0].returns) == (["x: number"], "string")
    assert summary.exports == ["f", "Foo", "Bar", "E", "A"]  # types and enums are importable too
    assert summary.default_export == "g"


LONG_BODY = """\
    total = 0
    for item in items:
        if item > 0:
            total += item * 2
        else:
            total -= 1
    return total
"""


def test_body_hash_ignores_name_comments_and_formatting_but_not_logic():
    first = parse("def one(items):\n" + LONG_BODY, "python").functions[0]
    renamed = parse("def two(items):  # a comment\n" + LONG_BODY, "python").functions[0]
    reformatted = parse("def one(items):\n" + LONG_BODY.replace("total += item * 2", "total   +=   item*2"), "python").functions[0]
    different = parse("def one(items):\n" + LONG_BODY.replace("item * 2", "item * 3"), "python").functions[0]

    assert first.body_hash is not None
    assert first.body_hash == renamed.body_hash == reformatted.body_hash
    assert first.body_hash != different.body_hash


def test_body_hash_is_skipped_for_tiny_bodies():
    assert parse("def tiny(): return 1\n", "python").functions[0].body_hash is None


def test_body_hash_works_for_javascript_and_typescript_methods():
    body = "{ let total = 0; for (const i of items) { if (i > 0) { total += i * 2 } else { total -= 1 } } return total }"
    js = parse(f"class K {{ calc(items) {body} }}", "javascript").classes[0].methods[0]
    ts = parse(f"class K {{ calc(items) {body} }}", "typescript").classes[0].methods[0]

    assert js.body_hash is not None and js.body_hash == ts.body_hash
