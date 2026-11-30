import importlib.util
import sys
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "benchmark_llm.py"
spec = importlib.util.spec_from_file_location("benchmark_llm", SCRIPT)
bench = importlib.util.module_from_spec(spec)
sys.modules["benchmark_llm"] = bench  # dataclasses look their module up here
spec.loader.exec_module(bench)


def result(setting, seconds, ok=True, tokens=None, issues=3, none_bug=None, arity_bug=None, error=None):
    return bench.RunResult(
        setting, seconds, ok, error=error, issues=issues, completion_tokens=tokens,
        found_none_bug=none_bug, found_arity_bug=arity_bug,
    )


def test_settings_are_parsed_and_validated():
    assert bench.parse_settings("default, LOW ,none") == ["default", "low", "none"]
    for bad in ["", " , ", "fast", "low,low"]:
        with pytest.raises(ValueError):
            bench.parse_settings(bad)


def test_percentile_uses_nearest_rank():
    assert bench.percentile([5, 1, 3, 2, 4], 0.9) == 5
    assert bench.percentile([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 0.9) == 90
    assert bench.percentile([7], 0.9) == 7


def test_request_counts_match_what_the_pipeline_really_sends():
    assert bench.requests_per_run("single", project_pass=True) == 1
    assert bench.requests_per_run("project", project_pass=True) == 4  # three file reviews and the project pass
    assert bench.requests_per_run("project", project_pass=False) == 3


def test_the_seeded_bug_check_reads_the_review_messages():
    none_bug, arity_bug = bench.seeded_bug_hits(["`safe_div` can return None here", "Calls it with one argument"])
    assert (none_bug, arity_bug) == (True, True)
    assert bench.seeded_bug_hits(["Add a docstring", "Rename x"]) == (False, False)


def test_a_summary_counts_only_successful_runs_in_its_timings():
    summary = bench.summarize(
        "low",
        [result("low", 10, tokens=500), result("low", 30, tokens=700), result("low", 200, ok=False, error="Timeout")],
    )

    assert (summary.runs, summary.succeeded) == (3, 2)
    assert summary.median_seconds == 20 and summary.max_seconds == 30  # the failed run's 200 s is excluded
    assert summary.median_output_tokens == 600 and summary.errors == ["Timeout"]


def test_a_summary_with_no_successful_runs_has_no_timings():
    summary = bench.summarize("none", [result("none", 5, ok=False, error="bad json")])

    assert summary.succeeded == 0 and summary.median_seconds is None and summary.p90_seconds is None


def test_seeded_bug_rates_are_reported_for_project_runs_only():
    project = bench.summarize("low", [result("low", 9, none_bug=True, arity_bug=False), result("low", 8, none_bug=True, arity_bug=True)])
    single = bench.summarize("low", [result("low", 9)])

    assert project.seeded_bugs_found == "2/2 None, 1/2 args"
    assert single.seeded_bugs_found is None


def test_the_table_has_one_aligned_row_per_setting_and_dashes_for_missing_values():
    table = bench.format_table(
        [bench.summarize("default", [result("default", 60, tokens=4500)]), bench.summarize("none", [result("none", 5, ok=False, error="x")])]
    )

    lines = table.splitlines()
    header = lines[0].split("  ")
    assert header[0] == "setting" and "past EOF" in lines[0] and "false errors" in lines[0] and len(lines) == 4
    assert "60.0" in lines[2] and "4500" in lines[2]
    assert lines[3].split()[1] == "0/1" and lines[3].split()[2] == "-"


def test_prompt_variants_are_parsed_and_labelled():
    assert bench.parse_prompts("new, LEGACY") == ["new", "legacy"]
    for bad in ["", "old", "new,new"]:
        with pytest.raises(ValueError):
            bench.parse_prompts(bad)
    assert bench.combo_label("none", "new", ["new"]) == "none"  # a single prompt keeps the plain label
    assert bench.combo_label("none", "legacy", ["new", "legacy"]) == "none/legacy"


def test_the_old_prompt_wording_is_kept_for_comparison():
    assert set(bench.LEGACY_PROMPTS) == {"SYSTEM_PROMPT", "CROSS_FILE_RULES", "PROJECT_SYSTEM_PROMPT", "GROUNDING"}
    assert "Reporting rules" not in bench.LEGACY_PROMPTS["SYSTEM_PROMPT"]


def test_noise_metrics_count_lines_past_the_end_duplicates_and_false_alarm_errors():
    from app.llm.schemas import FileReview, Issue

    def make(line, message, severity="info"):
        return Issue(line=line, category="logic", severity=severity, message=message, suggestion=None)

    reviews = [
        FileReview(path="pkg/calc.py", status="ok", issues=[
            make(3, "Returns None for a zero divisor which is risky", "error"),   # an error in a file with no bug
            make(3, "Returns None for a zero divisor, which is risky"),           # duplicate of the one above
            make(99, "points far past the end"),                                   # past the end of a 5 line file
        ]),
        FileReview(path="pkg/report.py", status="ok", issues=[make(2, "a real error in the buggy file", "error")]),
    ]

    bad, dups, false_errors = bench.noise_metrics(reviews, {"pkg/calc.py": 5, "pkg/report.py": 11})

    assert (bad, dups, false_errors) == (1, 1, 1)


def test_the_free_request_quota_is_read_from_openrouter_and_failures_return_none(monkeypatch):
    import io
    import json

    body = json.dumps({"data": {"free_model_daily_requests": {"used": 31, "limit": 50, "remaining": 19}}})
    monkeypatch.setattr(bench.urllib.request, "urlopen", lambda *a, **k: io.BytesIO(body.encode()))
    assert bench.free_requests_remaining() == 19

    def refuse(*a, **k):
        raise OSError("offline")

    monkeypatch.setattr(bench.urllib.request, "urlopen", refuse)
    assert bench.free_requests_remaining() is None

