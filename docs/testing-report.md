# Verify: testing report

**Date:** 2 December 2026
**Code tested:** branch `feature/analysis-jobs-frontend` at commit `cf4ca96`, plus the evaluation files, which are not
yet committed. That commit is not yet merged into `main`.

## 1. Summary

| Layer | What it checks | Result | Coverage |
| --- | --- | --- | --- |
| Backend tests (pytest) | analysis, API and data logic | 946 of 946 passed | 96% |
| Frontend tests (Jest) | components and pages | 848 of 848 passed (see 3.3) | 94% of lines, 89% of branches |
| Browser tests (Playwright) | whole user journeys | 28 of 28 passed | not measured |
| Build and lint | the app compiles and follows lint rules | build succeeds; 0 lint errors, 8 warnings | |
| Model evaluation | how good the findings are | 91% of planted bugs found; 70% precision | 36 files, 44 bugs |

The first four rows show that the software behaves as designed. Only the last says anything about the quality of the
findings, and it does so on a small set of simple examples.

## 2. Approach

Testing has two parts that answer different questions.

- **Software tests** (sections 3 to 5): does the code do what it should? The model is replaced by a stand-in with
  fixed answers, so results are repeatable, cost nothing and do not depend on the provider.
- **Model evaluation** (section 6): how many real problems does the review find, and how often is it wrong? This uses
  the real model on files whose bugs are known.

## 3. Backend and frontend tests

### 3.1 Backend: 946 tests

Run with pytest. No test calls the real model or touches a real database; Supabase is replaced by an in-memory
stand-in.

| Area | Tests |
| --- | --- |
| Suggested fixes, projects and versions | 164 |
| Parsing and the six languages | 141 |
| Handling model answers (repair, retries, cleanup, prompts, limits) | 133 |
| Accounts, guest limit, history, saving, export, CORS | 128 |
| Finding categories, verification status and security labels | 126 |
| Project context and the user's documents | 86 |
| Cross-file relationships and project review | 80 |
| Analysis jobs: progress, cancelling, time estimates | 58 |
| Evaluation and benchmark scripts | 30 |

Coverage of the application code (`app/` and `main.py`; scripts are not counted):

| Lines | Branches | Combined |
| --- | --- | --- |
| 97.2% | 92.0% | 96.1% |

### 3.2 Frontend: 848 tests in 115 files

Run with Jest and React Testing Library. Backend calls are mocked.

| Statements | Branches | Functions | Lines |
| --- | --- | --- | --- |
| 94.1% | 88.8% | 92.2% | 94.6% |

### 3.3 One unexplained failure

On the first coverage run for this report, 5 of the 115 frontend test files failed to run; the 830 tests that did run
all passed. Five later runs, three of them with an empty cache, passed all 848 tests. The error messages from the
failed run were not captured, so **the cause is unknown**. It should be treated as a possible intermittent problem and
watched. Jest also warns that a worker process did not shut down cleanly, which suggests a test leaves a timer or
other task running.

## 4. Browser tests: the full suite

Playwright drives the real frontend and backend in Google Chrome. Supabase and the model are local stand-ins
(`backend/e2e/server.py`).

| Journey | Tests |
| --- | --- |
| Using the app without signing in: analysis, progress, cancelling, errors, guest limit | 11 |
| History and report export, including privacy between users | 7 |
| Accounts: sign up, sign in, log out, change name | 5 |
| Projects, suggested fixes and documents | 3 |
| Phone-sized screen (emulated Pixel 7) | 2 |

All 28 passed. A "Review failed" line in the server output is expected: one test makes a review fail on purpose.

## 5. Build, lint and continuous integration

- The production build succeeds, with a warning that some bundles are larger than 500 kB.
- ESLint reports 0 errors and 8 warnings. The browser test code type-checks.
- GitHub Actions runs **only the frontend tests and build**, on changes under `frontend/`. Backend and browser tests
  run only when someone runs them by hand.

## 6. Model evaluation

### 6.1 Method

- **Test set:** 36 short files (3 to 30 lines), 6 each in Python, JavaScript, TypeScript, Java, C++ and SQL. 24 files
  contain 44 planted bugs (29 logic, 12 security, 3 resource handling); 12 are clean.
- **Model:** `nvidia/nemotron-3.5-super-vl:free` through OpenRouter, reasoning turned off. Run started
  3 December 2026 (UTC).
- **Procedure:** each file went through the app's single-file review. File names were not sent, and no project details,
  documents or related files were given.
- **Matching:** a finding matches a bug if it is within 2 lines of it and uses the expected wording. Matching is one to
  one, so repeating a finding earns nothing.
- **Measures:** precision (matched findings out of all findings), recall (bugs found out of bugs planted), F1, and the
  share of clean files that received an error or warning. Ranges are 95% Wilson intervals.

### 6.2 Results

| Measure | Errors and warnings | All findings |
| --- | --- | --- |
| Precision | 70% (40/57; 57–80%) | 63% (40/63; 51–74%) |
| Recall | 91% (40/44; 79–96%) | 91% (40/44; 79–96%) |
| F1 | 0.79 | 0.75 |
| Clean files flagged | 25% (3/12; 9–53%) | 25% (3/12; 9–53%) |

**Recall by type:** security 12/12, resource handling 3/3, logic 25/29.

**Recall by language:** Python 8/8, C++ 8/8, JavaScript 7/7, SQL 7/7, Java 6/8, TypeScript 4/6. Each language has too
few bugs to rank them reliably.

**By verification status** (share of findings that matched a planted bug):

| Status | Share |
| --- | --- |
| Verified | 7/7 |
| Review | 29/50 (58%) |
| Unverified | 4/6 (67%) |

### 6.3 Manual review of errors

These judgements were made by an AI assistant and **have not been checked by the team**.

- **Clean files:** all 3 flags were false. `recent.ts` was said to delete a value it had just saved, `repository.py`
  to use a closed cursor, and `result.ts` to not explicitly reject empty input. Two were reported as errors.
- **Missed bugs:** three were genuine misses (an unchecked HTTP error, integer division and unsafe concurrent
  updates). The fourth, in `inventory.ts`, was found but reported 3 lines from the labeled line, so the scorer did not
  count it. By hand the recall is 41/44; the official figure remains 40/44.
- **23 unmatched findings:** 4 pointed at a planted bug (mostly repeats), 12 were minor or unhelpful and 7 were wrong.

### 6.4 What was learned

1. Detection of these planted bugs is strong, especially for security problems.
2. False alarms are the main weakness, and wrong findings can be stated with confidence.
3. The `Review` status does not indicate that a finding is correct. It only shows that the finding refers to the code.
4. The app can report the same problem twice.

## 7. Limitations: what has not been tested

- **Real services:** the real Supabase database, its row-level security and database functions, and the
  `finding_verification.sql` migration.
- **The deployed site** on Render.
- **The model on realistic work:** larger files, multi-file projects, user documents and suggested fixes.
- **Repeatability:** the evaluation was run once with one model.
- **Evaluation validity:** the test files and answer key were written with AI help, are simpler than real code, and
  have not been reviewed by the team. The SQL results are helped by rules that find those bugs without the model.
- **Other kinds of testing:** load and performance, penetration testing, an accessibility audit, browsers other than
  Chrome, real phones, and testing with users. A separate script compares model speed settings; it was not rerun for
  this report.

## 8. Recommended next steps

1. Change the wording of `Review` so it is not read as "checked".
2. Remove repeated findings.
3. Have a team member check the evaluation labels and the manual judgements, then repeat the run.
4. Add the backend and browser tests to GitHub Actions.
5. Find the cause of the intermittent frontend failure.
6. Test against a separate real Supabase project, including the migration and row-level security.

## 9. How to run the tests

```bash
cd backend && ./venv/bin/python -m pytest --cov --cov-report=term-missing
```

```bash
cd frontend && npm run test:coverage
```

```bash
cd frontend && npm run test:e2e
```

Score the saved model run again without calling the model:

```bash
cd backend && ./venv/bin/python scripts/evaluate_llm.py --score evaluation/results/20261203-040704.json
```

A new model run (`--run`) uses the daily request limit; see `backend/evaluation/README.md`.
