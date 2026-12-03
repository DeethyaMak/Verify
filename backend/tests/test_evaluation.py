"""The evaluation set and its scoring. No test here calls the model."""

import importlib.util
import json
import sys
from pathlib import Path

import pytest

from app.analysis.registry import LANGUAGES, checks_for, syntax_errors_for

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "evaluate_llm.py"
spec = importlib.util.spec_from_file_location("evaluate_llm", SCRIPT)
evaluate = importlib.util.module_from_spec(spec)
sys.modules["evaluate_llm"] = evaluate
spec.loader.exec_module(evaluate)

CASES = evaluate.load_cases()


def bug(line=5, match="inject", kind="security"):
    return {"line": line, "match": match, "kind": kind, "about": "a bug"}


def finding(line=5, message="SQL injection", severity="error", suggestion=None, verification="review"):
    return {"line": line, "message": message, "severity": severity, "suggestion": suggestion, "verification": verification}


# ------------------------------------------------------------ the set itself


def test_every_language_has_buggy_and_clean_files():
    for language in LANGUAGES:
        group = [case for case in CASES if case["language"] == language.name]
        assert (len(group), sum(not case["bugs"] for case in group)) == (6, 2), language.name


def test_every_file_parses_without_syntax_errors():
    for case in CASES:
        assert syntax_errors_for(case["language"])(case["source"]) == 0, case["path"]


def test_every_file_is_labeled_and_every_label_has_a_file():
    on_disk = {p.relative_to(evaluate.EVALUATION / "cases").as_posix() for p in (evaluate.EVALUATION / "cases").rglob("*.*")}
    assert on_disk == {case["path"] for case in CASES}


def test_the_files_do_not_give_the_answers_away():
    for case in CASES:
        for word in ("bug", "vulnerab", "inject", "todo", "fixme", "unsafe", "leak"):
            assert word not in case["source"].lower(), (case["path"], word)


def test_the_first_files_cover_every_language():
    assert {case["language"] for case in CASES[:6]} == {language.name for language in LANGUAGES}
    assert any(not case["bugs"] for case in CASES[:18])


def test_the_sql_labels_agree_with_the_automatic_sql_checks():
    """A check on the labels: the rule-based SQL findings should find every planted SQL bug and no clean file."""
    for case in (c for c in CASES if c["language"] == "sql"):
        findings = [
            finding(i.line, i.message, i.severity, i.suggestion) for i in checks_for("sql")(case["source"])
        ]
        assert len(evaluate.match(findings, case["bugs"])) == len(case["bugs"]), case["path"]
        if not case["bugs"]:
            assert findings == [], case["path"]


# ------------------------------------------------------------ matching and scoring


def test_a_finding_must_be_near_the_line_and_name_the_bug():
    assert evaluate.says_the_bug(finding(line=7), bug(line=5))
    assert not evaluate.says_the_bug(finding(line=8), bug(line=5))
    assert not evaluate.says_the_bug(finding(message="Rename this variable"), bug())
    assert evaluate.says_the_bug(finding(message="Unsafe query", suggestion="Prevents injection"), bug())


def test_standard_labels_added_by_the_app_do_not_count_as_naming_the_bug():
    assert not evaluate.says_the_bug(finding(message="[OWASP A05 injection] Rename this"), bug())


def test_one_bug_is_credited_once_however_often_it_is_reported():
    assert len(evaluate.match([finding(), finding(line=6)], [bug()])) == 1


def test_as_many_bugs_as_possible_are_matched():
    # The first finding fits both bugs, the second only the first: both bugs must still be credited.
    findings = [finding(line=5, message="alpha beta"), finding(line=4, message="alpha")]
    bugs = [bug(line=5, match="alpha"), bug(line=6, match="beta")]
    assert evaluate.match(findings, bugs) == {0: 1, 1: 0}


def test_wilson_interval():
    assert evaluate.wilson(0, 0) is None
    low, high = evaluate.wilson(8, 10)
    assert (round(low, 2), round(high, 2)) == (0.49, 0.94)
    assert evaluate.wilson(10, 10)[1] == 1.0


def test_precision_recall_and_clean_files():
    cases = [
        {"path": "a.py", "language": "python", "bugs": [bug(), bug(line=20, match="leak", kind="resource")]},
        {"path": "b.py", "language": "python", "bugs": []},
        {"path": "c.py", "language": "python", "bugs": [bug()]},
        {"path": "d.py", "language": "python", "bugs": [bug()]},
    ]
    records = {
        "a.py": {"findings": [finding(), finding(line=40, message="odd name", severity="info", verification="unverified")]},
        "b.py": {"findings": [finding(message="made up", severity="warning", verification="unverified")]},
        "c.py": {"error": "TimeoutError"},
    }  # d.py was never run

    metrics = evaluate.score(cases, records)
    every, serious = metrics["views"]["all"], metrics["views"]["serious"]

    assert (metrics["scored"], metrics["total"], metrics["failed"]) == (2, 4, ["c.py"])
    assert (every["precision"]["hits"], every["precision"]["of"]) == (1, 3)
    assert (serious["precision"]["hits"], serious["precision"]["of"]) == (1, 2)
    assert (every["recall"]["hits"], every["recall"]["of"]) == (1, 2)
    assert (every["clean_files_flagged"]["hits"], every["clean_files_flagged"]["of"]) == (1, 1)
    assert every["recall_by"]["kind:resource"]["hits"] == 0
    assert every["matched_by_status"]["review"]["value"] == 1.0
    assert every["matched_by_status"]["unverified"]["value"] == 0.0
    assert "Files that failed (not scored): c.py" in evaluate.report(metrics)


def test_nothing_scored_reports_no_numbers():
    text = evaluate.report(evaluate.score([{"path": "a.py", "language": "python", "bugs": [bug()]}], {}))
    assert "Files scored: 0 of 1" in text and "n/a" in text


def test_comparison_uses_only_files_both_runs_answered():
    cases = [{"path": name, "language": "python", "bugs": [bug()]} for name in ("a.py", "b.py")]
    first = {"model": "one", "reasoning": None, "records": {"a.py": {"findings": [finding()]}, "b.py": {"findings": []}}}
    second = {"model": "two", "reasoning": "none", "records": {"a.py": {"findings": [finding()]}}}
    assert "Files both runs answered: 1" in evaluate.compare(cases, first, second)


# ------------------------------------------------------------ running


def saved_run(records=None):
    return {"model": "m", "reasoning": None, "records": records or {}}


def run(cases, review, saved=None):
    saved, writes = saved or saved_run(), []
    finished = evaluate.run_cases(
        cases, saved, lambda data: writes.append(json.dumps(data)), review=review, sleep=lambda seconds: None
    )
    return finished, saved, writes


def test_answers_are_saved_one_by_one_and_not_asked_for_again():
    asked = []
    done = saved_run({CASES[0]["path"]: {"findings": []}, CASES[1]["path"]: {"error": "TimeoutError"}})
    finished, saved, writes = run(CASES[:3], lambda case: asked.append(case["path"]) or [], done)

    assert finished and asked == [CASES[1]["path"], CASES[2]["path"]]  # the failed one is tried again
    assert len(writes) == 2 and saved["records"][CASES[1]["path"]] == {"findings": []}


def test_a_run_stops_after_repeated_failures():
    asked = []

    def broken(case):
        asked.append(case)
        raise RuntimeError("no such model")

    finished, saved, _ = run(CASES[:10], broken)
    assert not finished and len(asked) == evaluate.MAX_FAILURES_IN_A_ROW


def test_a_run_stops_at_the_rate_limit_without_marking_the_file(monkeypatch):
    import app.llm.client

    monkeypatch.setattr(app.llm.client, "refusal_reason", lambda exc: "The model's daily limit is used up.")

    def limited(case):
        raise RuntimeError("429")

    finished, saved, _ = run(CASES[:5], limited)
    assert not finished and saved["records"] == {}


def test_without_run_nothing_is_sent(monkeypatch, capsys):
    monkeypatch.setattr(evaluate, "run_cases", lambda *a, **k: pytest.fail("a dry run must not call the model"))
    assert evaluate.main(["--limit", "6"]) == 0
    assert "Nothing was sent" in capsys.readouterr().out
