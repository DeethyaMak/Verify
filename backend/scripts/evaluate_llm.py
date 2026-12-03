"""Measure how good the findings are, on a small set of files whose bugs are known.

Run from the backend folder, with the virtual environment active:

    python scripts/evaluate_llm.py                       # show the plan; sends nothing
    python scripts/evaluate_llm.py --run --limit 6       # real model calls on 6 files
    python scripts/evaluate_llm.py --run --resume evaluation/results/<file>.json
    python scripts/evaluate_llm.py --score evaluation/results/<file>.json
    python scripts/evaluate_llm.py --compare first.json second.json

Only --run calls the model. Each file is at least one real request against the daily limit (more when an
answer has to be retried). See evaluation/README.md for how findings are scored and what the numbers mean.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
EVALUATION = BACKEND / "evaluation"
sys.path.insert(0, str(BACKEND))

# A finding counts for a bug when it is this close to the bug's line and says what the bug is.
LINE_TOLERANCE = 2
# "all": every finding. "serious": errors and warnings only, leaving out suggestions.
VIEWS = {"all": ("error", "warning", "info"), "serious": ("error", "warning")}
MAX_FAILURES_IN_A_ROW = 3  # a bad key or a retired model fails every request; stop before using up the quota
_STANDARD_LABELS = re.compile(r"\[(?:OWASP|CWE|CERT)\b[^\]]*\]")


# ------------------------------------------------------------ the labeled set


def load_cases(root: Path = EVALUATION) -> list[dict]:
    """The labeled files, ordered so that a partial run still covers every language."""
    from app.analysis.registry import detect_language

    cases = []
    for entry in json.loads((root / "labels.json").read_text())["cases"]:
        source = (root / "cases" / entry["path"]).read_text()
        lines = source.splitlines()
        bugs = []
        for bug in entry["bugs"]:
            found = [number for number, line in enumerate(lines, 1) if bug["at"] in line]
            if len(found) != 1:
                raise ValueError(f"{entry['path']}: {bug['at']!r} must be on exactly one line, found on {found}")
            bugs.append({"line": found[0], "kind": bug["kind"], "about": bug["about"], "match": bug["match"]})
        cases.append({"path": entry["path"], "language": detect_language(entry["path"]), "source": source, "bugs": bugs})
    return interleave(cases)


def interleave(cases: list[dict]) -> list[dict]:
    """One file of each language in turn, with clean files spread among the buggy ones."""
    by_language: dict[str, list[dict]] = {}
    for case in cases:
        by_language.setdefault(case["language"], []).append(case)
    queues = []
    for group in by_language.values():
        buggy = [case for case in group if case["bugs"]]
        clean = [case for case in group if not case["bugs"]]
        queue = []
        while buggy or clean:
            queue += buggy[:2] + clean[:1]
            buggy, clean = buggy[2:], clean[1:]
        queues.append(queue)
    longest = max((len(queue) for queue in queues), default=0)
    return [queue[i] for i in range(longest) for queue in queues if i < len(queue)]


# ------------------------------------------------------------ scoring


def says_the_bug(finding: dict, bug: dict) -> bool:
    if abs(finding["line"] - bug["line"]) > LINE_TOLERANCE:
        return False
    text = _STANDARD_LABELS.sub(" ", f"{finding['message']} {finding.get('suggestion') or ''}")
    return re.search(bug["match"], text, re.IGNORECASE) is not None


def match(findings: list[dict], bugs: list[dict]) -> dict[int, int]:
    """Pairs findings with bugs, one to one, matching as many as possible: {finding index: bug index}.
    A second finding about an already matched bug is left unmatched, so repeating oneself is not rewarded."""
    pairs: dict[int, int] = {}

    def assign(bug_index: int, tried: set[int]) -> bool:
        order = sorted(range(len(findings)), key=lambda i: abs(findings[i]["line"] - bugs[bug_index]["line"]))
        for i in order:
            if i in tried or not says_the_bug(findings[i], bugs[bug_index]):
                continue
            tried.add(i)
            if i not in pairs or assign(pairs[i], tried):
                pairs[i] = bug_index
                return True
        return False

    for bug_index in range(len(bugs)):
        assign(bug_index, set())
    return pairs


def wilson(successes: int, total: int) -> tuple[float, float] | None:
    """95% confidence interval for a proportion (Wilson score), which stays sensible on small samples."""
    if total == 0:
        return None
    z = 1.96
    share = successes / total
    denominator = 1 + z * z / total
    centre = share + z * z / (2 * total)
    spread = z * math.sqrt(share * (1 - share) / total + z * z / (4 * total * total))
    return max(0.0, (centre - spread) / denominator), min(1.0, (centre + spread) / denominator)


def _ratio(successes: int, total: int) -> dict:
    return {"hits": successes, "of": total, "value": successes / total if total else None, "interval": wilson(successes, total)}


def score(cases: list[dict], records: dict[str, dict]) -> dict:
    """Metrics over the cases that have an answer. Failed and not-yet-run cases are left out, not counted as misses."""
    scored = [case for case in cases if "findings" in records.get(case["path"], {})]
    result: dict = {
        "scored": len(scored),
        "total": len(cases),
        "failed": sorted(path for path, record in records.items() if "error" in record),
        "views": {},
    }
    for view, severities in VIEWS.items():
        true_positives = findings_count = bugs_count = flagged_clean = clean = 0
        found: Counter = Counter()
        planted: Counter = Counter()
        by_status: Counter = Counter()
        right_by_status: Counter = Counter()
        missed, unmatched = [], []
        for case in scored:
            findings = [f for f in records[case["path"]]["findings"] if f["severity"] in severities]
            pairs = match(findings, case["bugs"])
            matched_bugs = set(pairs.values())
            true_positives += len(pairs)
            findings_count += len(findings)
            bugs_count += len(case["bugs"])
            if not case["bugs"]:
                clean += 1
                flagged_clean += any(f["severity"] in VIEWS["serious"] for f in findings)
            for index, bug in enumerate(case["bugs"]):
                for group in (("language", case["language"]), ("kind", bug["kind"])):
                    planted[group] += 1
                    found[group] += index in matched_bugs
                if index not in matched_bugs:
                    missed.append(f"{case['path']}:{bug['line']} {bug['about']}")
            for index, finding in enumerate(findings):
                status = finding.get("verification") or "unverified"
                by_status[status] += 1
                if index in pairs:
                    right_by_status[status] += 1
                else:
                    unmatched.append(f"{case['path']}:{finding['line']} [{finding['severity']}] {finding['message']}")
        precision = _ratio(true_positives, findings_count)
        recall = _ratio(true_positives, bugs_count)
        p, r = precision["value"], recall["value"]
        result["views"][view] = {
            "precision": precision,
            "recall": recall,
            "f1": None if p is None or r is None else (2 * p * r / (p + r) if p + r else 0.0),
            "clean_files_flagged": _ratio(flagged_clean, clean),
            "recall_by": {f"{group}:{name}": _ratio(found[group, name], planted[group, name]) for group, name in sorted(planted)},
            "matched_by_status": {status: _ratio(right_by_status[status], count) for status, count in sorted(by_status.items())},
            "missed": missed,
            "unmatched": unmatched,
        }
    return result


# ------------------------------------------------------------ printing


def _percent(ratio: dict) -> str:
    if ratio["value"] is None:
        return "n/a"
    low, high = ratio["interval"]
    return f"{ratio['value']:.0%} ({ratio['hits']}/{ratio['of']}, 95% range {low:.0%}-{high:.0%})"


def report(metrics: dict, header: str = "") -> str:
    lines = [header] if header else []
    lines.append(f"Files scored: {metrics['scored']} of {metrics['total']}")
    if metrics["failed"]:
        lines.append(f"Files that failed (not scored): {', '.join(metrics['failed'])}")
    for view, title in (("serious", "Errors and warnings"), ("all", "All findings")):
        data = metrics["views"][view]
        lines += [
            "",
            f"== {title}",
            f"Precision (share of findings that are a planted bug): {_percent(data['precision'])}",
            f"Recall (share of planted bugs found):                 {_percent(data['recall'])}",
            f"F1: {'n/a' if data['f1'] is None else format(data['f1'], '.2f')}",
            f"Clean files with an error or warning:                 {_percent(data['clean_files_flagged'])}",
        ]
    data = metrics["views"]["all"]
    lines += ["", "== Recall by group (all findings)"]
    lines += [f"{name:22} {_percent(ratio)}" for name, ratio in data["recall_by"].items()]
    lines += ["", "== Share of findings matching a planted bug, by verification status"]
    lines += [f"{name:22} {_percent(ratio)}" for name, ratio in data["matched_by_status"].items()]
    lines += ["", "== Planted bugs missed"] + (data["missed"] or ["none"])
    lines += ["", "== Findings that match no planted bug (check by hand; some may be real)"] + (data["unmatched"] or ["none"])
    return "\n".join(lines)


def compare(cases: list[dict], first: dict, second: dict) -> str:
    """Both runs scored on only the files both answered, so neither gains from an easier selection."""
    shared = {
        path for path, record in first["records"].items()
        if "findings" in record and "findings" in second["records"].get(path, {})
    }
    subset = [case for case in cases if case["path"] in shared]
    lines = [f"Files both runs answered: {len(subset)}"]
    for name, run in (("A", first), ("B", second)):
        data = score(subset, run["records"])["views"]["serious"]
        lines += [
            "",
            f"{name}: {run['model']} (reasoning: {run['reasoning'] or 'default'}), errors and warnings",
            f"  precision {_percent(data['precision'])}",
            f"  recall    {_percent(data['recall'])}",
        ]
    lines += ["", "When the 95% ranges overlap widely, this set is too small to say which is better."]
    return "\n".join(lines)


# ------------------------------------------------------------ running


def review_with_pipeline(case: dict) -> list[dict]:
    """One real review, through the same code the app uses. The file's name is not sent."""
    from app.pipeline import review_code

    return [
        {
            "line": issue.line,
            "severity": issue.severity.value,
            "category": issue.category.value,
            "message": issue.message,
            "suggestion": issue.suggestion,
            "verification": issue.verification_status.value,
        }
        for issue in review_code(case["source"], case["language"]).issues
    ]


def run_cases(cases, saved: dict, save, review=review_with_pipeline, pause: float = 4.0, sleep=time.sleep) -> bool:
    """Reviews the cases that have no answer yet, saving after each. False when it had to stop early."""
    from app.llm.client import refusal_reason

    failures_in_a_row = 0
    pending = [case for case in cases if "findings" not in saved["records"].get(case["path"], {})]
    for number, case in enumerate(pending, 1):
        if number > 1:
            sleep(pause)  # free models allow 20 requests a minute
        try:
            saved["records"][case["path"]] = {"findings": review(case)}
            failures_in_a_row = 0
            print(f"[{number}/{len(pending)}] {case['path']}: {len(saved['records'][case['path']]['findings'])} finding(s)")
        except Exception as exc:
            refused = refusal_reason(exc)
            if refused:
                print(f"Stopped: {refused} Continue later with --resume.")
                return False
            saved["records"][case["path"]] = {"error": type(exc).__name__}
            failures_in_a_row += 1
            print(f"[{number}/{len(pending)}] {case['path']}: failed ({type(exc).__name__}: {str(exc)[:200]})")
        save(saved)
        if failures_in_a_row >= MAX_FAILURES_IN_A_ROW:
            print(f"Stopped after {MAX_FAILURES_IN_A_ROW} failures in a row. Check the model name and key.")
            return False
    return True


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--run", action="store_true", help="call the real model")
    parser.add_argument("--limit", type=int, help="use only the first N files (every language comes first)")
    parser.add_argument("--language", help="use only this language's files")
    parser.add_argument("--out", type=Path, help="where to save the answers (default: evaluation/results/)")
    parser.add_argument("--resume", type=Path, help="continue a saved run, skipping files already answered")
    parser.add_argument("--pause", type=float, default=4.0, help="seconds between requests (default 4)")
    parser.add_argument("--score", type=Path, help="score a saved run again; sends nothing")
    parser.add_argument("--compare", type=Path, nargs=2, metavar=("A", "B"), help="compare two saved runs")
    args = parser.parse_args(argv)
    if args.limit is not None and args.limit < 1:
        parser.error("--limit must be at least 1")

    cases = load_cases()
    if args.compare:
        print(compare(cases, *(json.loads(path.read_text()) for path in args.compare)))
        return 0
    if args.score:
        saved = json.loads(args.score.read_text())
        print(report(score(cases, saved["records"]), f"Model: {saved['model']}, reasoning: {saved['reasoning'] or 'default'}"))
        return 0

    selected = [case for case in cases if not args.language or case["language"] == args.language]
    selected = selected[: args.limit]
    if not selected:
        parser.error("no files match")

    if not args.run:
        bugs = sum(len(case["bugs"]) for case in selected)
        print(f"{len(selected)} files ({sum(not c['bugs'] for c in selected)} clean), {bugs} planted bugs.")
        print(f"A run sends at least {len(selected)} requests, up to {2 * len(selected)} if answers have to be retried.")
        print("Nothing was sent. Add --run to call the model.")
        return 0

    from dotenv import load_dotenv

    load_dotenv(BACKEND / ".env")
    os.environ["SAVE_ANALYSES"] = "false"  # an evaluation must never write to the database
    from app.config import LLM_REASONING_EFFORT, MODEL_NAME

    settings = {"model": MODEL_NAME, "reasoning": LLM_REASONING_EFFORT}
    if args.resume:
        path = args.resume
        saved = json.loads(path.read_text())
        if {key: saved.get(key) for key in settings} != settings:
            print("That run used a different model or reasoning setting; mixing them would make the numbers meaningless.")
            return 2
    else:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        path = args.out or EVALUATION / "results" / f"{stamp}.json"
        if path.exists():
            print(f"{path} already exists. Use --resume to continue it.")
            return 2
        saved = {**settings, "started": stamp, "records": {}}

    def save(data: dict) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, indent=2) + "\n")

    print(f"Model: {MODEL_NAME}. Answers are saved to {path}")
    finished = run_cases(selected, saved, save, pause=args.pause)
    save(saved)
    print("\n" + report(score(selected, saved["records"])))
    return 0 if finished else 1


if __name__ == "__main__":
    raise SystemExit(main())
