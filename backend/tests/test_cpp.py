from pathlib import Path

import pytest

from app.analysis.cpp_parser import parse as parse_cpp
from app.analysis.registry import detect_language, parse
from app.analysis.relations import ParsedFile, build_graph

SAMPLES = Path(__file__).resolve().parent.parent / "samples"

SOURCE = """\
#include "util/helper.h"
#include "local.hpp"
#include <vector>
#include <string>

namespace acme {

/** A box. */
template <typename T>
class Box : public Base, private Other<T> {
public:
    Box(int a) : x(a) {}
    virtual ~Box() {}

    /// Gets.
    int get(int a, int b = 2, ...) const {
        if (a > 0 && b) {
            for (auto& v : items) { x++; }
        } else if (b) {
            x--;
        } else {}
        switch (a) { case 1: break; case 2: break; default: break; }
        return a ? 1 : 2;
    }

    void declared(int);
    operator bool() const { return true; }

private:
    int x;
};

struct P { int a; void m() {} };

}  // namespace acme

int add(int a, int b) {
    try { return a + b; } catch (const std::exception& e) { return 0; }
}

void acme::Box::run(char* p) {}

static int *ptr_ret(int n) { return nullptr; }

template <typename T> T mx(T a, T b) { return a > b ? a : b; }

class Fwd;
enum class E { A, B };
"""


@pytest.fixture(scope="module")
def summary():
    return parse_cpp(SOURCE)


def classes(summary):
    return {c.name: c for c in summary.classes}


def functions(summary):
    return {f.name: f for f in summary.functions}


# ---------------------------------------------------------------- structure


def test_classes_are_found_through_namespaces_and_templates_and_forward_declarations_are_skipped(summary):
    assert list(classes(summary)) == ["Box", "P"]  # `class Fwd;` has no body; the enum is not a class


def test_functions_are_found_at_file_level_through_templates_with_qualified_names_kept(summary):
    assert set(functions(summary)) == {"add", "acme::Box::run", "ptr_ret", "mx"}


def test_bases_drop_the_access_keywords_and_keep_template_arguments(summary):
    assert classes(summary)["Box"].bases == ["Base", "Other<T>"]


def test_methods_defined_in_the_class_body_are_listed_and_declarations_without_a_body_are_not(summary):
    names = {m.name for m in classes(summary)["Box"].methods}

    assert names == {"Box", "~Box", "get", "operator bool"}
    assert "declared" not in names


def test_parameters_count_defaults_and_ignore_the_ellipsis(summary):
    get = {m.name: m for m in classes(summary)["Box"].methods}["get"]

    assert (get.arg_count, get.params, get.returns) == (2, ["int a", "int b = 2"], "int")


def test_pointer_return_types_keep_their_star(summary):
    assert functions(summary)["ptr_ret"].returns == "int*"
    assert functions(summary)["add"].returns == "int"


def test_constructors_and_destructors_have_no_return_type(summary):
    methods = {m.name: m for m in classes(summary)["Box"].methods}

    assert methods["Box"].returns is None and methods["~Box"].returns is None


def test_doc_comments_mark_documented_templates_and_methods(summary):
    assert classes(summary)["Box"].has_docstring is True  # the comment sits above `template <...>`
    assert {m.name: m for m in classes(summary)["Box"].methods}["get"].has_docstring is True
    assert classes(summary)["P"].has_docstring is False


def test_exports_are_the_types_and_free_functions_a_header_offers(summary):
    assert set(summary.exports) == {"Box", "P", "add", "ptr_ret", "mx"}  # not the out-of-class `Box::run`


# ---------------------------------------------------------------- complexity


def test_complexity_counts_branches_loops_cases_catches_ternaries_and_logical_operators(summary):
    get = {m.name: m for m in classes(summary)["Box"].methods}["get"]

    # 1 + if, &&, for, else-if, case, case, ternary   (`default` and plain `else` add nothing)
    assert get.complexity == 8


def test_else_if_does_not_deepen_nesting(summary):
    get = {m.name: m for m in classes(summary)["Box"].methods}["get"]

    assert get.max_nesting_depth == 2  # if > for


def test_a_try_catch_adds_a_branch_and_a_level(summary):
    add = functions(summary)["add"]

    assert (add.complexity, add.max_nesting_depth) == (2, 1)


def test_the_sample_files_metrics_match_a_hand_count():
    parser = {m.name: m for m in parse_cpp((SAMPLES / "Sample.cpp").read_text()).classes[0].methods}

    # 1 + if(member) + if(coupon) + if(years>5) + else-if + ternary
    assert (parser["discount"].complexity, parser["discount"].max_nesting_depth) == (6, 3)


# ---------------------------------------------------------------- includes


def test_only_quoted_includes_are_imports_and_system_headers_are_left_out(summary):
    assert [(r.module, r.line) for r in summary.imports] == [("util/helper.h", 1), ("local.hpp", 2)]
    assert all(r.is_relative for r in summary.imports)


def test_an_include_inside_a_conditional_block_is_still_found():
    summary = parse_cpp('#ifdef WIN32\n#include "win.h"\n#endif\nint main() { return 0; }\n')

    assert [r.module for r in summary.imports] == ["win.h"]


def test_a_file_that_does_not_parse_cleanly_still_gives_a_summary():
    summary = parse_cpp("class Broken { void f( { };")

    assert summary.total_lines == 1


# ---------------------------------------------------------------- registry


@pytest.mark.parametrize("name", ["a.cpp", "a.cc", "a.cxx", "a.hpp", "a.hh", "a.hxx", "a.h", "A.CPP"])
def test_every_cpp_extension_selects_cpp(name):
    assert detect_language(name) == "cpp"


def test_cpp_is_registered_by_name():
    assert parse("class A {};", "cpp").classes[0].name == "A"


# ---------------------------------------------------------------- the include graph


def project():
    root = SAMPLES / "cpp_project"
    return [
        ParsedFile(str(path.relative_to(root)), "cpp", parse_cpp(path.read_text()))
        for path in sorted(root.rglob("*")) if path.suffix in (".cpp", ".h")
    ]


def edges(graph):
    return {(e.source, e.target) for e in graph.edges}


def test_includes_link_files_through_an_include_folder_the_compiler_would_search():
    graph = build_graph(project())

    # "util/strings.h" lives at include/util/strings.h
    assert ("src/main.cpp", "include/util/strings.h") in edges(graph)
    assert ("src/strings.cpp", "include/util/strings.h") in edges(graph)
    assert graph.unresolved == {}


def test_a_header_next_to_the_including_file_is_found_first():
    files = [
        ParsedFile("a/x.cpp", "cpp", parse_cpp('#include "x.h"\n')),
        ParsedFile("a/x.h", "cpp", parse_cpp("")),
        ParsedFile("b/x.h", "cpp", parse_cpp("")),
    ]

    assert edges(build_graph(files)) == {("a/x.cpp", "a/x.h")}


def test_with_several_candidates_the_closest_one_wins():
    files = [
        ParsedFile("app/src/main.cpp", "cpp", parse_cpp('#include "util/u.h"\n')),
        ParsedFile("app/include/util/u.h", "cpp", parse_cpp("")),
        ParsedFile("other/include/util/u.h", "cpp", parse_cpp("")),
    ]

    assert edges(build_graph(files)) == {("app/src/main.cpp", "app/include/util/u.h")}


def test_a_missing_quoted_header_is_reported_unresolved_but_a_system_header_is_not():
    files = [ParsedFile("m.cpp", "cpp", parse_cpp('#include "gone.h"\n#include <vector>\n'))]

    assert build_graph(files).unresolved == {"m.cpp": ["gone.h"]}


def test_an_include_cannot_reach_outside_the_upload():
    files = [ParsedFile("m.cpp", "cpp", parse_cpp('#include "../../etc/x.h"\n#include "/abs/x.h"\n'))]

    assert build_graph(files).edges == []


def test_two_headers_including_each_other_are_reported_as_a_cycle():
    files = [
        ParsedFile("a.h", "cpp", parse_cpp('#include "b.h"\n')),
        ParsedFile("b.h", "cpp", parse_cpp('#include "a.h"\n')),
    ]

    assert build_graph(files).cycles == [["a.h", "b.h"]]
