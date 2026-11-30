import pytest

from app.analysis.registry import detect_language, parse
from app.analysis.relations import ParsedFile, build_graph


def pf(path: str, source: str = "") -> ParsedFile:
    language = detect_language(path)
    return ParsedFile(path, language, parse(source, language))


def edges_of(graph):
    return [(e.source, e.target, e.kind, e.names) for e in graph.edges]


# ---------------------------------------------------------------- JavaScript / TypeScript


def test_js_relative_imports_resolve_extensions_index_files_and_esm_specifiers():
    graph = build_graph(
        [
            pf(
                "web/x.ts",
                'import { b } from "./b";\n'
                'import c from "./c";\n'
                'import d from "./d.js";\n'
                'import e from "../lib/e";\n',
            ),
            pf("web/b.ts"),
            pf("web/c/index.ts"),
            pf("web/d.ts"),
            pf("lib/e.js"),
        ]
    )

    assert edges_of(graph) == [
        ("web/x.ts", "lib/e.js", "static", ["default"]),
        ("web/x.ts", "web/b.ts", "static", ["b"]),
        ("web/x.ts", "web/c/index.ts", "static", ["default"]),
        ("web/x.ts", "web/d.ts", "static", ["default"]),
    ]
    assert graph.unresolved == {}


def test_js_prefers_the_exact_file_over_an_index_folder():
    graph = build_graph([pf("a.ts", 'import x from "./b";'), pf("b.ts"), pf("b/index.ts")])

    assert [e.target for e in graph.edges] == ["b.ts"]


def test_js_packages_are_ignored_but_missing_relative_files_are_reported():
    graph = build_graph(
        [pf("a.ts", 'import r from "react";\nimport m from "./missing";\nimport o from "../../outside";')]
    )

    assert graph.edges == []
    assert graph.unresolved == {"a.ts": ["../../outside", "./missing"]}


def test_js_import_kinds_and_names_are_preserved():
    source = (
        'import { a } from "./t";\n'
        'export { b } from "./t";\n'
        'const c = require("./t");\n'
        'async function f() { await import("./t"); }\n'
    )
    graph = build_graph([pf("m.js", source), pf("t.js")])

    assert [(e.kind, e.names, e.line) for e in graph.edges] == [
        ("dynamic", [], 4),
        ("reexport", ["b"], 2),
        ("require", [], 3),
        ("static", ["a"], 1),
    ]


def test_js_importing_the_current_folder_resolves_to_its_index():
    graph = build_graph([pf("pkg/a.ts", 'import x from ".";'), pf("pkg/index.ts")])

    assert [(e.source, e.target) for e in graph.edges] == [("pkg/a.ts", "pkg/index.ts")]


# ---------------------------------------------------------------- Python


def test_python_relative_imports():
    graph = build_graph(
        [
            pf("src/a.py", "from .b import f\nfrom ..pkg.mod import g\n"),
            pf("src/b.py"),
            pf("pkg/mod.py"),
        ]
    )

    # `..pkg` climbs out of `src/` to the upload root, where `pkg/mod.py` lives.
    assert edges_of(graph) == [
        ("src/a.py", "pkg/mod.py", "static", ["g"]),
        ("src/a.py", "src/b.py", "static", ["f"]),
    ]


def test_python_from_dot_import_picks_submodules_and_falls_back_to_the_package_init():
    graph = build_graph(
        [
            pf("pkg/a.py", "from . import b, helper\n"),
            pf("pkg/b.py"),
            pf("pkg/__init__.py", "def helper(): pass\n"),
        ]
    )

    assert edges_of(graph) == [
        ("pkg/a.py", "pkg/__init__.py", "static", ["helper"]),
        ("pkg/a.py", "pkg/b.py", "static", ["b"]),
    ]


def test_python_relative_import_above_the_upload_root_is_unresolved():
    graph = build_graph([pf("a.py", "from ..x import y\n"), pf("x.py")])

    assert graph.edges == []
    assert graph.unresolved == {"a.py": ["..x"]}


def test_python_absolute_import_matches_by_path_suffix():
    graph = build_graph(
        [
            pf("src/main.py", "import app.utils\nfrom app.models import User\nimport os\n"),
            pf("src/app/utils.py"),
            pf("src/app/models/__init__.py"),
        ]
    )

    assert edges_of(graph) == [
        ("src/main.py", "src/app/models/__init__.py", "static", ["User"]),
        ("src/main.py", "src/app/utils.py", "static", []),
    ]
    assert graph.unresolved == {}  # `os` is external and absolute imports are never "missing"


def test_python_absolute_import_prefers_the_closest_of_several_matches():
    graph = build_graph(
        [
            pf("service_a/main.py", "from utils import f\n"),
            pf("service_a/utils.py"),
            pf("service_b/utils.py"),
        ]
    )

    assert [e.target for e in graph.edges] == ["service_a/utils.py"]


def test_python_from_package_import_submodule_works_without_an_init_file():
    graph = build_graph([pf("main.py", "from pkg import mod\n"), pf("pkg/mod.py")])

    assert edges_of(graph) == [("main.py", "pkg/mod.py", "static", ["mod"])]


def test_python_wildcard_import_targets_the_module():
    graph = build_graph([pf("a.py", "from b import *\n"), pf("b.py")])

    assert edges_of(graph) == [("a.py", "b.py", "static", ["*"])]


# ---------------------------------------------------------------- Graph


def test_repeated_imports_of_one_file_merge_into_a_single_edge():
    graph = build_graph([pf("a.py", "from b import x\nfrom b import y, x\n"), pf("b.py")])

    assert [(e.names, e.line) for e in graph.edges] == [(["x", "y"], 1)]


def test_self_imports_are_dropped():
    graph = build_graph([pf("a.py", "import a\n")])

    assert graph.edges == []
    assert graph.unresolved == {}


def test_two_file_cycle():
    graph = build_graph([pf("a.py", "import b\n"), pf("b.py", "import a\n"), pf("c.py")])

    assert graph.cycles == [["a.py", "b.py"]]


def test_three_file_cycle_and_a_dependent_that_is_not_part_of_it():
    graph = build_graph(
        [
            pf("a.py", "import b\n"),
            pf("b.py", "import c\n"),
            pf("c.py", "import a\n"),
            pf("d.py", "import a\n"),
        ]
    )

    assert graph.cycles == [["a.py", "b.py", "c.py"]]


def test_a_chain_is_not_a_cycle():
    graph = build_graph([pf("a.py", "import b\n"), pf("b.py", "import c\n"), pf("c.py")])

    assert graph.cycles == []


def test_unrelated_files_have_no_edges_and_form_singleton_clusters():
    graph = build_graph([pf("a.py", "x = 1\n"), pf("b.ts", "let y = 1;\n"), pf("c.js", "var z;\n")])

    assert graph.edges == []
    assert graph.clusters == [["a.py"], ["b.ts"], ["c.js"]]
    assert graph.cycles == []


def test_clusters_group_connected_files_across_directions():
    graph = build_graph(
        [
            pf("a.py", "import b\n"),
            pf("b.py"),
            pf("c.py", "import b\n"),
            pf("d.py"),
        ]
    )

    assert graph.clusters == [["a.py", "b.py", "c.py"], ["d.py"]]


def test_node_metrics_include_class_methods():
    source = """\
def simple():
    return 1

class K:
    def busy(self, x):
        if x:
            for i in x:
                if i:
                    return i
        return 0
"""
    (node,) = build_graph([pf("a.py", source)]).nodes

    assert (node.function_count, node.class_count) == (2, 1)
    assert node.max_complexity == 4  # the method's: 1 + if + for + if
    assert node.language == "python"
    assert node.line_count == 10


def test_output_is_deterministic_regardless_of_input_order():
    files = [pf("b.py", "import a\n"), pf("a.py"), pf("c.py", "import b\n")]

    forward = build_graph(files)
    backward = build_graph(list(reversed(files)))

    assert forward == backward
    assert [n.path for n in forward.nodes] == ["a.py", "b.py", "c.py"]


def test_mixed_languages_resolve_within_their_own_language_rules():
    graph = build_graph(
        [
            pf("py/a.py", "import b\n"),
            pf("py/b.py"),
            pf("web/x.ts", 'import y from "./y";'),
            pf("web/y.ts"),
        ]
    )

    assert [(e.source, e.target) for e in graph.edges] == [("py/a.py", "py/b.py"), ("web/x.ts", "web/y.ts")]
    assert graph.clusters == [["py/a.py", "py/b.py"], ["web/x.ts", "web/y.ts"]]


@pytest.mark.parametrize("path", ["lone.py", "lone.ts"])
def test_a_single_file_builds_a_trivial_graph(path):
    graph = build_graph([pf(path)])

    assert [n.path for n in graph.nodes] == [path]
    assert graph.clusters == [[path]]


# ---------------------------------------------------------------- related_files / robustness

from app.analysis.relations import related_files  # noqa: E402


def test_related_files_lists_both_directions_and_ranks_imports_first():
    graph = build_graph(
        [
            pf("main.py", "from lib import a, b, c\nfrom util import u\n"),
            pf("lib.py", "def a(): pass\ndef b(): pass\ndef c(): pass\n"),
            pf("util.py", "def u(): pass\n"),
            pf("caller.py", "import main\n"),
        ]
    )

    refs = related_files(graph, "main.py")

    assert [(r.path, r.direction, r.names) for r in refs] == [
        ("lib.py", "imports", ["a", "b", "c"]),  # three shared names outrank one
        ("util.py", "imports", ["u"]),
        ("caller.py", "imported_by", []),
    ]


def test_related_files_for_an_unrelated_file_is_empty():
    graph = build_graph([pf("a.py", "x = 1\n"), pf("b.py", "y = 2\n")])

    assert related_files(graph, "a.py") == []


def test_a_cycle_is_listed_from_each_side():
    graph = build_graph([pf("a.py", "import b\n"), pf("b.py", "import a\n")])

    assert [(r.path, r.direction) for r in related_files(graph, "a.py")] == [("b.py", "imports"), ("b.py", "imported_by")]


def test_duplicate_paths_keep_the_first_file():
    first, second = pf("a.py", "import b\n"), pf("a.py", "x = 1\n")
    graph = build_graph([first, second, pf("b.py")])

    assert [n.path for n in graph.nodes] == ["a.py", "b.py"]
    assert [(e.source, e.target) for e in graph.edges] == [("a.py", "b.py")]
