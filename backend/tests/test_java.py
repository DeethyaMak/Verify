from pathlib import Path

import pytest

from app.analysis.java_parser import parse as parse_java
from app.analysis.registry import detect_language, parse
from app.analysis.relations import ParsedFile, build_graph

SAMPLES = Path(__file__).resolve().parent.parent / "samples"

SOURCE = """\
package com.acme.app;

import com.acme.util.Helper;
import static com.acme.util.Strings.trim;
import java.util.*;

/** A service. */
public class Service extends Base implements Runnable, Comparable<Service> {
    private int x;

    public Service() {}

    /** Runs. */
    @Override
    public void run(int a, String... rest) {
        if (a > 0 && x < 1) {
            for (int i = 0; i < a; i++) { x++; }
        } else if (a < 0) {
            x--;
        } else {
            x = 0;
        }
        switch (a) {
            case 1: x = 1; break;
            case 2: x = 2; break;
            default: x = 3;
        }
        int y = a > 1 ? 1 : 2;
        try { x = y; } catch (Exception e) { x = 2; }
    }

    static class Inner { void f() {} }
    enum Color { RED, GREEN; int g() { return 1; } }
}

interface Shape extends A, B { double area(); }
record Point(int x, int y) { int sum() { return x + y; } }
"""


@pytest.fixture(scope="module")
def summary():
    return parse_java(SOURCE)


def classes(summary):
    return {c.name: c for c in summary.classes}


def methods(summary, cls):
    return {m.name: m for m in classes(summary)[cls].methods}


# ---------------------------------------------------------------- structure


def test_every_kind_of_type_is_found_and_nested_ones_are_named_through_their_outer_type(summary):
    assert list(classes(summary)) == ["Service", "Service.Inner", "Service.Color", "Shape", "Point"]


def test_there_are_no_top_level_functions_because_java_methods_all_belong_to_a_type(summary):
    assert summary.functions == []


def test_bases_hold_the_superclass_and_every_interface(summary):
    assert classes(summary)["Service"].bases == ["Base", "Runnable", "Comparable<Service>"]
    assert classes(summary)["Shape"].bases == ["A", "B"]


def test_methods_and_constructors_are_listed_with_their_signature_details(summary):
    run = methods(summary, "Service")["run"]

    assert set(methods(summary, "Service")) == {"Service", "run"}  # the constructor is named for its class
    assert (run.arg_count, run.params, run.returns) == (2, ["int a", "String... rest"], "void")
    assert methods(summary, "Service")["Service"].returns is None


def test_javadoc_marks_documented_types_and_methods(summary):
    assert classes(summary)["Service"].has_docstring is True
    assert methods(summary, "Service")["run"].has_docstring is True  # an annotation in between does not hide it
    assert methods(summary, "Service")["Service"].has_docstring is False
    assert classes(summary)["Shape"].has_docstring is False


def test_enum_methods_after_the_constants_and_interface_and_record_methods_are_found(summary):
    assert set(methods(summary, "Service.Color")) == {"g"}
    assert set(methods(summary, "Shape")) == {"area"}
    assert set(methods(summary, "Point")) == {"sum"}


def test_exports_are_the_top_level_type_names(summary):
    assert summary.exports == ["Service", "Shape", "Point"]


# ---------------------------------------------------------------- complexity


def test_complexity_counts_branches_loops_cases_catches_ternaries_and_logical_operators(summary):
    # 1 + if, &&, for, else-if, case, case, ternary, catch   (`default` and plain `else` add nothing)
    assert methods(summary, "Service")["run"].complexity == 9


def test_else_if_does_not_deepen_nesting_but_a_real_inner_block_does(summary):
    # if > for  is depth 2; the else-if and the switch/try that follow sit at depth 1
    assert methods(summary, "Service")["run"].max_nesting_depth == 2


def test_a_method_with_no_branches_has_complexity_one_and_no_nesting(summary):
    f = methods(summary, "Service.Inner")["f"]

    assert (f.complexity, f.max_nesting_depth) == (1, 0)


def test_the_sample_files_metrics_match_a_hand_count():
    discount = {m.name: m for m in parse_java((SAMPLES / "Sample.java").read_text()).classes[0].methods}["discount"]

    # 1 + if(member) + if(coupon) + if(years>5) + else-if + ternary + catch
    assert (discount.complexity, discount.max_nesting_depth) == (7, 3)


# ---------------------------------------------------------------- imports


def test_a_plain_import_is_the_package_and_the_class(summary):
    refs = {(r.module, tuple(r.names)) for r in summary.imports}

    assert ("com.acme.util", ("Helper",)) in refs


def test_a_static_import_names_the_class_as_module_and_the_member_as_name(summary):
    assert ("com.acme.util.Strings", ("trim",)) in {(r.module, tuple(r.names)) for r in summary.imports}


def test_a_wildcard_import_takes_everything_in_the_package(summary):
    assert ("java.util", ("*",)) in {(r.module, tuple(r.names)) for r in summary.imports}


def test_imports_are_never_relative_so_library_imports_are_not_reported_as_unresolved(summary):
    assert all(not r.is_relative and r.level == 0 for r in summary.imports)
    assert [r.line for r in summary.imports] == [3, 4, 5]


def test_a_file_that_does_not_parse_cleanly_still_gives_a_summary():
    summary = parse_java("public class Broken { void f( { }")

    assert summary.total_lines == 1 and summary.classes[0].name == "Broken"


# ---------------------------------------------------------------- registry


def test_java_is_registered_by_extension_and_name():
    assert detect_language("src/Main.java") == "java"
    assert parse("class A {}", "java").classes[0].name == "A"


# ---------------------------------------------------------------- the import graph


def project():
    root = SAMPLES / "java_project"
    return [
        ParsedFile(str(path.relative_to(SAMPLES)), "java", parse_java(path.read_text()))
        for path in sorted(root.rglob("*.java"))
    ]


def edges(graph):
    return {(e.source.split("/")[-1], e.target.split("/")[-1], tuple(e.names)) for e in graph.edges}


def test_imports_link_files_by_package_path_whatever_the_source_root():
    graph = build_graph(project())

    assert ("Greeter.java", "Strings.java", ("Strings",)) in edges(graph)  # `import com.acme.util.Strings;`
    assert ("Main.java", "Strings.java", ("*",)) in edges(graph)  # `import com.acme.util.*;`
    assert graph.unresolved == {} and graph.cycles == []


def test_the_same_graph_results_under_a_different_source_root():
    shifted = [ParsedFile("src/main/java/" + p.path.split("java_project/")[1], "java", p.summary) for p in project()]

    assert edges(build_graph(shifted)) == edges(build_graph(project()))


def test_an_import_of_a_library_or_missing_class_adds_no_edge():
    only_main = [p for p in project() if p.path.endswith("Main.java")]

    graph = build_graph(only_main)

    assert graph.edges == [] and graph.unresolved == {}


def test_a_nested_class_or_static_member_resolves_to_the_file_of_its_outer_class():
    util = ParsedFile("com/acme/util/Strings.java", "java", parse_java("package com.acme.util; public class Strings {}"))
    nested = ParsedFile("A.java", "java", parse_java("import com.acme.util.Strings.Inner; class A {}"))
    static = ParsedFile("B.java", "java", parse_java("import static com.acme.util.Strings.clean; class B {}"))

    graph = build_graph([util, nested, static])

    assert edges(graph) == {("A.java", "Strings.java", ("Inner",)), ("B.java", "Strings.java", ("clean",))}


def test_two_classes_importing_each_other_are_reported_as_a_cycle():
    a = ParsedFile("p/A.java", "java", parse_java("package p; import p.B; class A {}"))
    b = ParsedFile("p/B.java", "java", parse_java("package p; import p.A; class B {}"))

    assert build_graph([a, b]).cycles == [["p/A.java", "p/B.java"]]
