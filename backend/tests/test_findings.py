from app.analysis.findings import cycle_findings, duplicate_findings, static_findings, unresolved_findings
from app.analysis.registry import detect_language, parse
from app.analysis.relations import ParsedFile, build_graph

BODY = """\
    total = 0
    for item in items:
        if item > 0:
            total += item * 2
        else:
            total -= 1
    return total
"""


def pf(path, source=""):
    language = detect_language(path)
    return ParsedFile(path, language, parse(source, language))


def test_two_file_and_three_file_cycles_are_worded_differently():
    two = build_graph([pf("a.py", "import b\n"), pf("b.py", "import a\n")])
    three = build_graph([pf("a.py", "import b\n"), pf("b.py", "import c\n"), pf("c.py", "import a\n")])

    (first,) = cycle_findings(two)
    (second,) = cycle_findings(three)
    assert first.message == "Circular import between a.py and b.py."
    assert second.message == "Circular import among a.py, b.py, c.py."
    assert (first.severity.value, first.category.value, first.origin) == ("warning", "dependencies", "static")
    assert second.files == ["a.py", "b.py", "c.py"]


def test_a_missing_import_is_reported_per_file_with_correct_grammar():
    graph = build_graph([pf("a.ts", 'import x from "./gone";'), pf("b.ts", 'import x from "./g1";\nimport y from "./g2";')])

    one, many = unresolved_findings(graph)
    assert one.message == "`a.ts` imports `./gone`, which is not among the uploaded files."
    assert many.message == "`b.ts` imports `./g1`, `./g2`, which are not among the uploaded files."
    assert one.severity.value == "info" and one.files == ["a.ts"]


def test_identical_bodies_in_different_files_are_reported_once():
    files = [
        pf("a.py", "def calc(items):\n" + BODY),
        pf("b.py", "def other(items):  # comment\n" + BODY),
        pf("c.py", "def unrelated(items):\n" + BODY.replace("* 2", "* 5")),
    ]

    (finding,) = duplicate_findings(files)
    assert finding.files == ["a.py", "b.py"]
    assert "`calc` in a.py (lines 1-8)" in finding.message and "`other` in b.py" in finding.message
    assert finding.category.value == "duplication" and finding.origin == "static"


def test_duplicates_inside_one_file_and_tiny_functions_are_ignored():
    files = [
        pf("a.py", "def one(items):\n" + BODY + "\ndef two(items):\n" + BODY),
        pf("b.py", "def tiny(): return 1\n"),
        pf("c.py", "def tiny(): return 1\n"),
    ]

    assert duplicate_findings(files) == []


def test_duplicate_methods_are_found_and_long_lists_are_summarised():
    method = "class K:\n    def calc(self, items):\n" + BODY.replace("\n    ", "\n        ").replace("    total = 0", "        total = 0", 1)
    files = [pf(f"f{i}.py", method) for i in range(6)]

    (finding,) = duplicate_findings(files)
    assert len(finding.files) == 6 and "and 2 more" in finding.message


def test_static_findings_are_ordered_by_severity_and_are_empty_for_a_clean_project():
    files = [pf("a.py", "import b\nfrom .gone import x\ndef c(items):\n" + BODY), pf("b.py", "import a\n"), pf("d.py", "def e(items):\n" + BODY)]
    findings = static_findings(build_graph(files), files)

    assert [f.severity.value for f in findings] == ["warning", "info", "info"]
    assert [f.category.value for f in findings] == ["dependencies", "dependencies", "duplication"]

    clean = [pf("a.py", "x = 1\n"), pf("b.py", "y = 2\n")]
    assert static_findings(build_graph(clean), clean) == []
