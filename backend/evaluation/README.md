# Evaluation set

36 short files with 44 planted bugs, used to measure the findings Verify reports: 6 files per language, of which 4
have bugs and 2 are clean. `labels.json` records each bug. The code in `cases/` is **deliberately flawed**; never
copy it into the app. Passwords and keys in it are made up.

## Running it

From `backend/`, with the virtual environment active:

```bash
python scripts/evaluate_llm.py
```

That only prints the plan. These call the real model and use the daily request limit, which the whole API key
shares, **including the live site**:

```bash
python scripts/evaluate_llm.py --run --limit 6
```

```bash
python scripts/evaluate_llm.py --run
```

Answers are saved to `evaluation/results/` after each file. If a run stops, continue it with `--run --resume <file>`.
A saved run can be scored again (`--score <file>`) or compared with another (`--compare <a> <b>`) at no cost. To try
another model or reasoning setting, set `MODEL_NAME` or `LLM_REASONING_EFFORT` and start a new run.

## How findings are scored

A finding **matches** a planted bug when it is within 2 lines of it and its message or suggestion matches the bug's
`match` pattern. Each bug is matched at most once and each finding to at most one bug.

| Number | Meaning |
| --- | --- |
| Precision | of the findings reported, the share that match a planted bug |
| Recall | of the planted bugs, the share that were found |
| F1 | one number balancing the two |
| Clean files flagged | clean files that got an error or warning |

Each is given for errors and warnings, and for all findings. Files whose review failed are left out and listed.

## What the numbers do and do not show

- **Precision is a lower bound.** A finding that is true but not labeled counts as wrong. Read the unmatched list.
- **Matching is by wording.** A correct finding phrased unusually can be missed, so check the missed list too.
- **The set is small** (44 bugs). Read the 95% ranges: a difference of a few points means nothing.
- **The set is easy and was written with AI help**, with short files and textbook bugs. Real code is harder, so do
  not quote these numbers as accuracy on real projects. Have people review the labels before relying on them.
- **It tests single files only**, not cross-file findings or the user's documents.
- **SQL is flattered:** the rule-based SQL checks find every planted SQL bug without the model.
- **Results vary** from run to run. Repeat a run before drawing conclusions.
