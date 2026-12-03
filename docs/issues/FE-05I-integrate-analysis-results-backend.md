# FE-05I — Integrate Analysis & Results Frontend with Backend APIs

**Priority:** High  
**Estimate:** 5 points

## User Story

As a Verify user, I want the Analysis and Results screens to use real backend job status and result data so that the frontend accurately reflects the progress and outcome of my submitted code analysis.

## Goal

Connect the existing Analysis and Results frontend components to the completed backend contracts from:

- BE-ANALYSIS-01 — Analysis job status/progress
- BE-ANALYSIS-02 — Analysis cancellation
- BE-RESULTS-01 — Structured analysis results
- BE-RESULTS-02 — Report export
- BE-RESULTS-03 — Finding verification status *(added Dec 2, commit `cf4ca96`)*
- BE-RESULTS-04 — Unified finding categories *(added Dec 2, commit `cf4ca96`)*

This ticket should **reuse the existing FE-05 Analysis/Results components** rather than rebuild their UI.

Replace fixture/mock data with real backend data while preserving existing component APIs where practical.

## Reference Screenshots

![Analysis stage](Verify%20%E2%80%94%20Analyzing.png)

![Results stage](Verify%20%E2%80%94%20Results%20Dashboard.png)

## Current Frontend State

**Updated after merging `feature/analysis-jobs-frontend` (Dec 2, commit `cf4ca96`, "Backend VE") — the ticket's entire premise for Subtasks 9–10 is now out of date.** Three things exist:

- `frontend/src/dev/live-analysis-sidebar-preview-page.tsx` and `frontend/src/dev/results-dashboard-preview-page.tsx` — isolated, unrouted, fixture-only pages. Still just a visual/structural reference; not part of the production flow.
- The **real, production-routed** `AnalysisFlow` → `AnalysisPage` → `ResultsPage` (`frontend/src/components/new-analysis/`) — already live, and already substantially wired to the real backend job contract as of commits `4459839`/`d6aded1`.
  - `AnalysisPage` already renders real `AnalysisJob` status/stages/metrics/cancellation (`job`, `signedIn`, `cancelling`, `cancelProblem`, `fileErrors` props) — Subtasks 2–6 below are **already implemented**, not greenfield work.
  - `ResultsPage` already renders the real `ProjectReviewResult` for `SeveritySummary` (real 3-level `error/warning/info` counts) and `ExportReportStatus`/`useReportExport` (real `GET /analyses/{analysis_id}/export`) — Subtask 8 and 12 below are **already implemented**.
- **New as of `cf4ca96`:** the backend now implements BE-RESULTS-03 (deterministic finding verification, `backend/app/llm/verification.py`) and BE-RESULTS-04 (a single unified `FindingCategory` enum shared by per-file and project-level findings, `backend/app/llm/schemas.py`). `ProjectReviewResult`/`ReviewResponse` now expose computed `verificationCounts` and `issuesByCategory` totals. `VerificationStatusPanel` and `CategoriesPanel` have both been rewired to consume this real data (`result.verificationCounts`, `result.issuesByCategory`) instead of the hardcoded `Verified 18/Review 4/Unverified 2` and `Security 8/Reliability 6/Maintainability 5/Performance 3/Standards 2` fixtures this ticket previously had to plan around. **Subtasks 9–10 are therefore already implemented, not remaining work** — see the revised sections below.
- Persisting `verification_status` requires running the new `backend/sql/finding_verification.sql` migration once against Supabase; until it's run, saves still succeed (the insert degrades gracefully, dropping the column) but every finding reads back as `unverified`.

See "Backend Implementation Audit" below for exactly what changed and what's left.

---

## Integration Flow

Actual implemented flow (confirmed against `backend/app/routes/jobs.py` and `frontend/src/lib/analysis.ts`/`analysis-job.ts`):

```text
New Analysis
    ↓
POST /analysis-jobs  or  POST /analysis-jobs/snippet
  (signed-in: Authorization: Bearer <token>; guest: X-Device-Id header — one of the two is required)
    ↓
202 Accepted + AnalysisStatus { analysisId, status: "queued", ... }
    ↓
Navigate to Analysis stage
    ↓
GET /analysis-jobs/{analysisId}  (poll: 300ms first check, then every 1500ms)
    ↓
Render real progress/stages/metrics (AnalysisStatus.stages/progressPercent/metrics)
    ↓
status becomes "completed"
    ↓
GET /analysis-jobs/{analysisId}/result  →  ProjectReviewResult
    ↓
Navigate/render Results page
```

Guests and signed-in users use the exact same endpoints; ownership is by `device_id` (guest) or `user_id` (signed-in), enforced server-side (`Job.belongs_to`). A guest's result is only reachable this way, from server memory, until the job is pruned (`JOB_TTL_SECONDS`) — it is never written to the database, so it can't later be listed, re-fetched, or exported like a signed-in user's saved analysis (see "Backend Implementation Audit" below).

Failure flow:

```text
running
   ↓
failed
   ↓
show safe backend error
```

Cancellation flow:

```text
running
   ↓
Cancel Analysis
   ↓
backend cancellation request
   ↓
cancelled
   ↓
return to appropriate input/recovery state
```

---

## Existing Components to Integrate

Reuse the existing implementations, including where available. Actual production names (confirmed
after the `main` merge) differ in places from the names below, which came from the dev-preview pages:

```text
AnalysisPage                      (real; already wired)
AnalysisProgressLayout            (real; already wired)
AnalysisStageList / AnalysisStageRow  (real; already wired)
LiveSignalsCard                   (real; already wired)
CancelAnalysisButton              -> cancel button lives inline in AnalysisProgressLayout, not a separate component
AnalysisContextCard               -> not yet reintroduced in the production AnalysisPage; check before adding

ResultsPage                       (real; already wired)
SeveritySummary / SeveritySummaryCard  (real; already wired, real data)
VerificationStatusCard            -> production component is VerificationStatusPanel (real data as of `cf4ca96` — Subtask 9)
CategoryBreakdownCard / CategoryProgressRow -> production component is CategoriesPanel (real data as of `cf4ca96` — Subtask 10)
ReviewCoverage                     -> not present in production ResultsPage at all (Subtask 11: leave it that way)
```

Do not redesign these components unless backend integration reveals a genuine contract mismatch.

---

# Subtask 1 — Audit Actual Backend Contracts

**Done — see "Backend Implementation Audit" below**, reconciled against `feature/full_stack` and `main`
history. Short version: BE-ANALYSIS-01/02 are implemented as `backend/app/routes/jobs.py`
(`/analysis-jobs*`), merged from `origin/main` (commits `4459839`, `d6aded1`) on Nov 30. BE-RESULTS-02
(export) was already implemented (`71ce43f`). BE-RESULTS-01 was never a separate contract — structured
results are the `ProjectReviewResult` shape the job's result endpoint returns.

### Acceptance Criteria

- [x] Exact frontend-to-backend mapping is documented before implementation.
- [x] No frontend API route is invented when an implemented route already exists.
- [x] Any mismatch between existing frontend types and backend contracts is reported before changing components.

---

# Subtask 2 — Update Analysis API Client

**Already implemented** in `frontend/src/lib/api.ts`. Confirmed real names (not the suggested ones below):

```ts
// Real, in frontend/src/lib/api.ts
startProjectJob(files, context, documentIds): Promise<AnalysisJob>       // POST /analysis-jobs
startSnippetJob(code, language, context, documentIds): Promise<AnalysisJob> // POST /analysis-jobs/snippet
getAnalysisJob(id, signal): Promise<AnalysisJob>                          // GET /analysis-jobs/{id}
getAnalysisJobResult(id, signal): Promise<ProjectReviewResult>            // GET /analysis-jobs/{id}/result
cancelAnalysisJob(id): Promise<AnalysisJob>                               // POST /analysis-jobs/{id}/cancel
```

`AnalysisJob` (camelCase, matches backend `AnalysisStatus`): `analysisId`, `status`, `progressPercent`,
`stages`, `metrics`, `startedAt?`, `finishedAt?`, `estimatedRemainingSeconds?`, `saved?`, `error?`.

### Acceptance Criteria

- [x] Submission reads and stores the returned `analysisId`.
- [x] Frontend no longer assumes review submission returns final findings synchronously.
- [x] API types match implemented backend schemas.
- [x] Backend error responses are normalized safely for UI use.

---

# Subtask 3 — Integrate AnalysisFlow with Job Lifecycle

**Already implemented** in `frontend/src/components/new-analysis/analysis-flow.tsx` and
`frontend/src/lib/analysis.ts` (`runAnalysis`, `followJob`). Verify against the real contract rather
than re-architecting it.

### Acceptance Criteria

- [x] `analysisId` is retained after creation.
- [x] Analysis stage begins after successful job creation.
- [x] Existing snippet/file/project submission state is preserved correctly.
- [x] Duplicate submissions remain prevented.
- [x] Failed and cancelled states remain distinct from completed.

---

# Subtask 4 — Poll Real Analysis Status

**Already implemented** in `frontend/src/lib/analysis-job.ts` (`followJob`: 300ms first check, then
1500ms, with retry-on-transient-failure and abort support).

Real backend stage IDs (`backend/app/jobs/models.py: StageId`) — use these, not the placeholder ones
previously listed here:

```text
parsing          — "Reading files"
relationships    — "Linking related files"
file_review      — "Reviewing files"
project_review   — "Cross-file checks"
saving           — "Saving to history"
```

`visibleStages()` in `analysis-job.ts` already filters these per source (snippet vs. files) and
sign-in state (a guest's job never shows "saving" since it's never saved).

### Acceptance Criteria

- [x] Backend stage status drives `AnalysisStageRow`.
- [x] Backend overall `progressPercent` drives the progress bar.
- [x] Stage durations use backend numeric duration values.
- [x] Progress never comes from client-side simulated calculations.
- [x] Polling stops cleanly on terminal states.

---

# Subtask 5 — Wire Live Signals & Analysis Context

**Already implemented** via `LiveSignalsCard` reading `AnalysisJob.metrics`. The real `AnalysisMetrics`
shape (`backend/app/jobs/models.py`) only has three fields — `dataFlowPaths`/`rulesEvaluated` from the
original suggestion do not exist and are not measured by the backend (explicit code comment: "not
measured, so not reported"):

```ts
metrics: {
  filesIndexed: number;
  totalFiles: number;
  linesInspected: number;
};
```

### Acceptance Criteria

- [x] Available metrics render from backend data.
- [x] Missing metrics do not create empty or misleading rows.
- [x] Backend `startedAt` is used when available.
- [x] ETA appears only when backend supplies it.
- [x] Analysis Context remains valid when optional values are absent.

---

# Subtask 6 — Integrate Real Cancellation

**Already implemented**: `AnalysisPage`'s cancel button calls through to `cancelAnalysisJob` (via
`runAnalysis`'s `cancelOnAbort`), shows a `cancelling` state, and disables once cancellation is
confirmed or `cancelProblem.tooLate` (backend `Finishing`/`NotCancellable` errors, i.e. the job was
already committing to save or had already finished).

### Acceptance Criteria

- [x] Cancel calls the real backend endpoint.
- [x] Cancel button disables while cancellation is pending.
- [x] Duplicate cancel requests are prevented.
- [x] Cancelled job is not treated as failed.
- [x] Polling does not continue indefinitely after confirmed cancellation.

---

# Subtask 7 — Fetch & Normalize Real Results

**Partially already implemented**, but not via one `ResultsDashboardModel` object: `AnalysisFlow`
fetches the real `ProjectReviewResult` via `getAnalysisJobResult()` and passes it straight to
`ResultsPage` (`frontend/src/lib/analysis.ts` already has small real-data selectors —
`severityCounts()`, `totalFindingsCount()`, `analyzedFileCount()` — used by `SeveritySummary`). Follow
that existing pattern (small selectors over the raw result) for Categories rather than introducing a
new model type:

```ts
// Shape to add to analysis.ts, matching the pattern severityCounts() already uses
function categoryCounts(result: AnalysisResult): Array<{ name: string; count: number }> {
  // aggregate per-file Category and/or project-level ProjectCategory values present in `result`
}
```

Do not change the backend contract merely to match this model unless a genuine backend gap is
discovered and documented first.

---

# Subtask 8 — Wire Results Header & Severity Summary

**Already implemented.** `ResultsPage` builds its header/subtitle from `draft`/`startedAt`/`completedAt`,
and `SeveritySummary` renders real Error/Warning/Info counts via `severityCounts(result)`. Verify
against the acceptance criteria below; no rework expected.

### Acceptance Criteria

- [x] Results title uses real backend project/result data.
- [x] Missing project name uses existing fallback behavior.
- [x] Metadata is derived from structured result data.
- [x] Error/Warning/Info counts come from real results.
- [x] Severity totals reconcile to total findings where applicable.
- [x] No production severity counts remain hardcoded.
- [x] No fourth severity level (e.g. Critical/High/Medium/Low) is introduced on the frontend.

---

# Subtask 9 — Wire Verification Status

**Superseded — now already implemented**, by commit `cf4ca96` ("Backend VE", merged from
`feature/analysis-jobs-frontend` Dec 2). This ticket's original decision ("no verified/confidence field
exists anywhere, remove the panel") is no longer accurate: the backend added BE-RESULTS-03, a
deterministic classifier (`backend/app/llm/verification.py: classify_issue`/`classify_project_issue`)
that assigns every finding a `verification_status` of `verified | review | unverified`, computed purely
from the code and the finding itself — never from the model's own claims or from severity:

- `verified` — a static check (SQL file rules, circular imports, un-uploaded imports, duplicate function
  bodies) or a complexity finding whose measured cyclomatic complexity actually exceeds the limit.
- `review` — a model finding that names code within 2 lines of where it points, or a cross-file finding
  whose files are genuinely linked in the import graph.
- `unverified` — everything else, plus any finding saved before this field existed.

`ProjectReviewResult` and `ReviewResponse` both expose a computed `verificationCounts` total
(`{ verified, review, unverified }`, camelCase over the wire). `VerificationStatusPanel`
(`frontend/src/components/new-analysis/verification-status-panel.tsx`) now takes `counts?: VerificationCounts`
and renders `result.verificationCounts` from `results-page.tsx`, falling back to an explanatory message
("Verification status isn't available for this result") when the field is absent (e.g. a pre-migration
record). A new `VerificationChip` (`verification-chip.tsx`) shows the per-finding status inline in the
findings list. Persistence round-trips through Supabase (`issue_rows`/`project_issue_rows` now write
`verification_status`; `history.py` reads it back, defaulting unknown/missing values to `unverified`) —
but only once `backend/sql/finding_verification.sql` has been run; until then, inserts still succeed
(column dropped gracefully) and saved findings simply read back as `unverified`.

Covered by `backend/tests/test_results_contract.py` (classification, API contract, persistence
round-trip, missing-column fallback) and `frontend/src/components/new-analysis/verification-status-panel.test.tsx`,
plus `frontend/e2e/guest.spec.ts` and `frontend/e2e/history-and-export.spec.ts`.

### Acceptance Criteria

- [x] `VerificationStatusPanel` renders real backend `verificationCounts`, not fixture data.
- [x] No mock verification counts (18/4/2) remain reachable from production.
- [x] A result without verification data (pre-migration/older record) shows a safe fallback, not fabricated counts.
- [x] Verification status persists through save/history/export and survives a database missing the migration.

---

# Subtask 10 — Wire Category Breakdown

**Superseded — now already implemented**, by commit `cf4ca96`. The original concern (per-file and
project-level findings using two incompatible enums, with no defined mapping onto the mockup's labels)
is resolved differently than this ticket anticipated: BE-RESULTS-04 **unifies** both into one
`FindingCategory` enum (`backend/app/llm/schemas.py`) —
`security, performance, logic, complexity, naming, style, best_practice, dependencies, duplication,
architecture, consistency, other` — with `FILE_CATEGORIES`/`PROJECT_CATEGORIES` only constraining which
subset each model call is *offered*, not the stored type. A `normalize_category()` helper maps model
synonyms (e.g. `formatting`/`readability` → `style`, `vulnerability` → `security`) onto the canonical
set and anything unrecognized becomes `other`, so no finding is ever dropped or rejected for its category.

`CategoriesPanel` (`frontend/src/components/new-analysis/categories-panel.tsx`) was rewritten exactly per
this ticket's original intent: it takes `counts?: Record<string, number>` bound to
`result.issuesByCategory` (a computed field aggregating every per-file and project-level finding),
formats ids mechanically (`best_practice` → "Best Practice"), drops zero-count categories, sorts
descending by count with alphabetical tie-break, renders proportional bars, and shows a safe
"Category totals aren't available for this result" / "No findings to categorize" message for the
missing/empty cases instead of fabricating data.

Covered by `backend/tests/test_results_contract.py` and
`frontend/src/components/new-analysis/categories-panel.test.tsx`, plus `frontend/e2e/guest.spec.ts`.

### Acceptance Criteria

- [x] Category names come from real backend result data (`issuesByCategory`).
- [x] Category counts come from real findings/backend aggregates.
- [x] Category bars reflect actual relative values.
- [x] Unknown categories render gracefully (via the `other` catch-all and mechanical label formatting).
- [x] Zero/empty category states render safely.
- [x] No production category counts remain hardcoded.

---

# Subtask 11 — Wire Review Coverage

**No change needed to remove anything** — unlike Subtasks 9/10, `ReviewCoverage`/a coverage percentage
is not currently rendered anywhere in the production `ResultsPage` at all. Keep it that way.

**Decision (per Backend Implementation Audit):** `ProjectStats` exposes only file/issue counts
(`total_files`, `failed_files`, `total_issues`, `issues_by_severity`, `issues_by_category`) — nothing
resembling a coverage percentage, and no commit in `feature/full_stack`/`main` history ever added one.
There is no deterministic, documented formula to derive it from.

Confirmed:

- Do not add a Review Coverage card to the production Results page.
- The isolated dev-preview component/fixture may keep its mock `96%` for design reference only.

**Update (per `cf4ca96`):** `CategoriesPanel` itself now has a small footer row reading "Review
coverage: Not measured yet" — this is not a numeric value and is not the `ReviewCoverage` component;
it is an explicit disclosure that the metric is unsupported, consistent with "omit rather than
fabricate." No change needed here.

### Acceptance Criteria

- [x] Review Coverage uses real backend data or a documented deterministic derivation. *(still correctly omitted — no backend field exists)*
- [x] Unsupported coverage is omitted rather than fabricated. *(the Categories panel footer says so explicitly)*
- [x] Valid coverage is displayed in the 0–100% range. *(n/a — not displayed)*
- [x] No production hardcoded coverage percentage remains.

---

# Subtask 12 — Wire Export Report

**Already implemented.** `ResultsPage` already uses `useReportExport(result.analysis_id)` →
`fetchAnalysisReport()` → real `GET /analyses/{analysis_id}/export?format=md`
(`backend/app/routes/history.py`, `backend/app/reports/export.py`/`markdown.py`, commit `71ce43f`).
Duplicate exports are already prevented (`useReportExport` guards on an in-flight `AbortController`),
and the unavailable/no-history state already shows a safe explanatory message
(`exportUnavailable` in `results-page.tsx`). Verify against the acceptance criteria; no rework expected.

This endpoint requires `current_user` (signed-in) — see the Guest/Anonymous Persistence note below.
For an anonymous analysis there is still no persisted `analysis_id` to export, even though the same
analysis's live/just-finished job result can now be read ephemerally (Subtask 7) — this is a backend
integration limitation to report, not something to work around on the frontend.

### Acceptance Criteria

- [x] Export invokes the real backend report endpoint.
- [x] Successful export uses the backend-generated report.
- [x] Failed export does not corrupt Results page state.
- [x] Export remains keyboard accessible.

---

# Subtask 13 — Handle Failed Analysis

**Already implemented.** Backend `AnalysisError` (`backend/app/jobs/models.py`) is exactly this shape,
plus an optional `files: FileError[]`; `AnalysisPage` already renders `error`/`fileErrors` with a safe
message and a retry/edit-input recovery path, and stops polling on `failed` (`isOver()` in
`analysis-job.ts`). Verify against the acceptance criteria; no rework expected.

Do not expose:

- stack traces
- raw provider errors
- raw LLM responses
- internal exception details
- credentials/secrets

### Acceptance Criteria

- [x] Failed jobs stop polling.
- [x] Safe backend error message is displayed.
- [x] Error code may be retained for diagnostics/logic.
- [x] Failed analysis is not displayed as completed Results.

---

# Subtask 14 — Remove Production Mock/Fixture Wiring

**Now complete**, as of commit `cf4ca96`. Both remaining fixture call sites are resolved:

- `<VerificationStatusPanel />` in `results-page.tsx` now renders `counts={result.verificationCounts}` —
  real backend data, not the hardcoded Verified/Review/Unverified (Subtask 9).
- `<CategoriesPanel />` in `results-page.tsx` now renders `counts={result.issuesByCategory}` — real
  backend data, not the hardcoded Security/Reliability/Maintainability/Performance/Standards (Subtask 10).

Example mock Results values that must not remain in production (confirmed gone from both components'
source):

```text
Verified 18
Review 4
Unverified 2

Security 8
Reliability 6
Maintainability 5
Performance 3
Standards 2
```

Fixtures remain for:

- unit tests
- isolated component tests (`frontend/src/dev/results-dashboard-preview-page.tsx`)
- Storybook/preview infrastructure
- deterministic visual testing

They are not imported by the real production Analysis/Results workflow.

### Acceptance Criteria

- [x] Production Analysis page uses backend state only.
- [x] Production Results page uses backend result data only.
- [x] No permanent preview route remains. *(dev preview pages remain unrouted)*
- [x] Fixtures remain test-only where useful.

---

# Subtask 15 — Integration Tests

**Superseded — already implemented**, verified Dec 3 by running the full suites (not just reading source):
`frontend: npx jest` → **115 suites / 848 tests passed**; `backend: python -m pytest` → **925 passed, 3 failed**.
The 3 failures (`test_sql.py::test_a_join_with_no_condition_and_no_where_is_a_cartesian_product` and two
dependents in `test_fixes.py`) were confirmed to already fail at `f0e9b0a`, before this ticket's merge —
a pre-existing SQL "Cartesian join" detection bug, unrelated to this ticket's scope.

The lifecycle this subtask describes is already covered by pre-existing tests, not newly written here:
`frontend/src/test/lib/analysis-job.test.ts` (`followJob`/`runAnalysis`/`visibleStages`),
`frontend/src/test/components/new-analysis/analysis-flow.test.tsx` (submit → Analysis → Results,
cancellation, retry), `severity-summary.test.tsx`/`severity-summary-card.test.tsx`, and
`report-export.test.ts`/`results-page.actions.test.tsx` for export. Add tests for the complete frontend
lifecycle using mocked HTTP responses (reference shape below; already satisfied by the files above).

## Happy Path

```text
submit
→ 202 analysisId
→ queued
→ running
→ progress updates
→ completed
→ fetch result
→ Results page
```

## Failure Path

```text
submit
→ running
→ failed
→ safe error UI
```

## Cancellation Path

```text
submit
→ running
→ cancel
→ cancelled
→ recovery/input state
```

## Results Analytics

```text
backend result
→ severity normalization
→ Verification Status
→ Category Breakdown
→ Review Coverage
```

**Update (per `cf4ca96`):** Verification Status and Category Breakdown integration are now covered —
backend: `backend/tests/test_results_contract.py` (classification rules, API contract, persistence
round-trip); frontend unit: `categories-panel.test.tsx`, `verification-status-panel.test.tsx`,
`results-page.placeholders.test.tsx`; e2e: `frontend/e2e/guest.spec.ts` (live verification + category
totals), `frontend/e2e/history-and-export.spec.ts` (status survives save/reload), `frontend/e2e/mobile.spec.ts`
(responsive layout). Review Coverage has no numeric behavior to test since it stays omitted; only the
Categories panel's "Not measured yet" disclosure is user-facing.

## Export Path

```text
completed result
→ Export report
→ backend export invoked
```

### Acceptance Criteria

- [x] Asynchronous submission contract is tested. *(`analysis-job.test.ts`: "runAnalysis and the backend job")*
- [x] Polling behavior is tested. *(`analysis-job.test.ts`: `followJob` describe block, `FIRST_POLL_MS`/`POLL_MS`)*
- [x] Polling stops on all terminal states. *(completed/failed/cancelled/aborted, each has its own test)*
- [x] Backend stage mapping is tested. *(`visibleStages` describe block)*
- [x] Analysis → Results transition is tested. *(`analysis-flow.test.tsx`)*
- [x] Severity summary integration is tested. *(`severity-summary.test.tsx`, `severity-summary-card.test.tsx`)*
- [x] Verification Status integration is tested. *(`test_results_contract.py`, `verification-status-panel.test.tsx`, `guest.spec.ts`, `history-and-export.spec.ts`)*
- [x] Category Breakdown integration is tested. *(`test_results_contract.py`, `categories-panel.test.tsx`, `guest.spec.ts`)*
- [x] Review Coverage supported/unsupported behavior is tested. *(stays omitted; covered implicitly by `results-page.placeholders.test.tsx`)*
- [x] Cancellation is tested. *(`analysis-flow.test.tsx`: "AnalysisFlow and the backend job" describe block)*
- [x] Export is tested. *(`report-export.test.ts`, `results-page.actions.test.tsx`)*
- [x] Tests do not depend on real wall-clock sleeps. *(`jest.useFakeTimers()` throughout)*
- [x] Existing unit tests remain passing. *(verified Dec 3: 848/848 frontend, 925/928 backend — the 3 backend failures pre-date this ticket's merge)*

---

# Overall Acceptance Criteria

- [x] New Analysis submission uses the asynchronous backend job contract. *(already implemented)*
- [x] Returned `analysisId` drives subsequent status/result calls. *(already implemented)*
- [x] Analysis page displays real backend progress. *(already implemented)*
- [x] Stage statuses and durations come from backend data. *(already implemented)*
- [x] Live metrics come from backend data when available. *(already implemented)*
- [x] No production analysis progress is simulated. *(already implemented)*
- [x] Cancellation uses the real analysis-jobs cancel endpoint. *(already implemented)*
- [x] Completed jobs retrieve real structured results via `GET /analysis-jobs/{id}/result`. *(already implemented)*
- [x] Results header uses real backend data. *(already implemented)*
- [x] Severity Summary uses real backend data. *(already implemented)*
- [x] Verification Status uses real backend data (BE-RESULTS-03 implemented in `cf4ca96`; panel kept and wired, not removed — Subtask 9).
- [x] Categories use real backend data (BE-RESULTS-04 implemented in `cf4ca96`, unified `FindingCategory` enum — Subtask 10).
- [x] Review Coverage is omitted (never implemented, confirmed correct as-is; Categories panel now explicitly discloses this).
- [x] Export uses the real existing export endpoint. *(already implemented)*
- [x] Failed/cancelled/completed states are handled distinctly. *(already implemented)*
- [x] Polling stops correctly on terminal states. *(already implemented)*
- [x] Production Results page contains no hardcoded demo analytics.
- [x] Isolated component fixtures remain test-only.
- [x] No backend schema changes are introduced by this ticket unless an integration mismatch is discovered and documented first. *(the verification/category schema changes were delivered by a separate, already-merged backend commit, not by this ticket's own frontend work)*
- [x] Guest-only limitation (no persisted history/export once a job's TTL passes) is documented, not silently worked around or silently dropped. *(README.md, "Limits": "A restart or redeploy loses unfinished jobs and guests' results (saved analyses stay in History)... Finished jobs are dropped after an hour.")*
- [ ] `backend/sql/finding_verification.sql` has been run against the target Supabase database (deployment/ops follow-up, outside this repo's scope — without it, verification status still works live but never survives a save).

---

# Out of Scope

- Redesigning Analysis or Results screens
- New backend job architecture
- New backend result schemas
- SSE/WebSocket migration
- New progress calculations
- New report-generation format
- New analytics unsupported by the real result contract
- New Finding Detail UI not already implemented

---

# Backend Implementation Audit (feature/full_stack + main history)

**Updated Nov 30 after merging `origin/main` into this branch.** The first pass of this audit (below,
superseded in part) concluded BE-ANALYSIS-01/02 were never implemented anywhere. That was accurate for
`feature/full_stack` at the time, but `main` had newer work this branch hadn't merged yet. Re-running
`git log HEAD..origin/main --oneline` surfaced:

```text
f0e9b0a Merge pull request #99 from DeethyaMak/feature/analysis-jobs-frontend
d6aded1 Show live analysis progress and connect Cancel
bec7579 Merge pull request #98 from DeethyaMak/feature/analysis-jobs
4459839 Add analysis job status and cancellation
fee8d57 Merge pull request #97 from DeethyaMak/deploy-setup
1d7b613 Prepare for deployment
```

**A. BE-ANALYSIS-01 (async job creation + status/progress).** **Implemented.** Commit `4459839` ("Add
analysis job status and cancellation", merged via PR #98) adds `backend/app/jobs/{job,models,store,runner,errors}.py`
and `backend/app/routes/jobs.py` (`POST /analysis-jobs`, `POST /analysis-jobs/snippet`,
`GET /analysis-jobs/{id}`, `GET /analysis-jobs/{id}/result`). Commit `d6aded1` ("Show live analysis
progress and connect Cancel", merged via PR #99) wires the frontend (`frontend/src/lib/analysis-job.ts`,
updated `analysis.ts`/`api.ts`, `analysis-flow.tsx`, `analysis-page.tsx`) to poll it for real.

**B. BE-ANALYSIS-02 (cancellation).** **Implemented**, in the same `4459839`/`d6aded1` pair \u2014
`POST /analysis-jobs/{id}/cancel`, backed by `Job.cancel()`'s cooperative-cancellation state machine
(`backend/app/jobs/job.py`), and wired on the frontend via `cancelAnalysisJob()` / `AnalysisPage`'s
cancel button.

**C. BE-RESULTS-01 (structured results).** Still not a separate contract \u2014 `GET /analysis-jobs/{id}/result`
returns the same `ProjectReviewResult` shape the original synchronous `/review/project` always returned.

**D. BE-RESULTS-02 (report export).** Implemented earlier, in commit `71ce43f` on `feature/full_stack`
(unchanged by this merge) \u2014 `GET /analyses/{analysis_id}/export`.

**E/F. Still present, nothing removed.** All of the above are present at the new HEAD (`f0e9b0a`); the
merge was a clean fast-forward (`086f01a..f0e9b0a`) with no conflicts, so nothing from either branch was
overwritten.

**G. Exact routes/schemas now implemented:**

```text
POST   /analysis-jobs               202 + AnalysisStatus   background project review; multipart files
POST   /analysis-jobs/snippet       202 + AnalysisStatus   background snippet review; JSON body
GET    /analysis-jobs/{id}          AnalysisStatus         status/progress/stages/metrics; no-store
GET    /analysis-jobs/{id}/result   ProjectReviewResult     only once status is "completed"
POST   /analysis-jobs/{id}/cancel   AnalysisStatus          queued/running -> cancelled; no-op if already cancelled

POST   /review, /review/file, /review/project   unchanged, still synchronous (kept for existing callers)
GET    /analyses, /analyses/{id}, /analyses/{id}/export, DELETE /analyses/{id}   unchanged, still current_user-only
```

Ownership of a job: `Requester(user_id, device_id)` \u2014 signed-in via `Authorization: Bearer`, guest via an
`X-Device-Id` header (already sent by the frontend, `frontend/src/lib/device-id.ts`). A guest **must**
send one or the other (`DeviceIdRequired` error otherwise). `Job.belongs_to()` enforces that only the
owner can read status/result or cancel; a job that isn't yours looks exactly like one that doesn't
exist (404). Guest jobs also count against the existing per-device guest review cap while running.

Jobs live in server memory only (`JobStore`), pruned after `JOB_TTL_SECONDS` once finished \u2014 a completed
guest job's result is readable via `GET /analysis-jobs/{id}/result` only until it's pruned. It is never
written to the database (`repository.save_project_analysis`/`save_single_review` still return `None` for
an anonymous caller), so unlike a signed-in user's analysis, it can never later appear in `/analyses`,
be re-fetched after the TTL, or be exported via `/analyses/{id}/export`.

## Resolved Decisions (no longer open questions)

- **Severity stays 3-level** (`error | warning | info`); no Critical/High/Medium/Low mapping is
  introduced. Already correctly implemented (`SeveritySummary`, Subtask 8).
- **Categories are fully data-driven**: render whatever category keys the result actually contains, format
  IDs mechanically, no hand-picked synonym mapping. **Implemented in commit `cf4ca96`** ("Backend VE",
  Dec 2) — the backend unified the per-file/project-level enums into one `FindingCategory`
  (BE-RESULTS-04) and `CategoriesPanel` now renders `result.issuesByCategory` (Subtask 10).
- **Verification Status now has a real, documented derivation** — superseding the earlier conclusion
  that no field or safe derivation existed. Commit `cf4ca96` added BE-RESULTS-03
  (`backend/app/llm/verification.py`), a deterministic classifier run purely against the code, never the
  model's own claims. `VerificationStatusPanel` is **kept** (not removed) and now renders real
  `result.verificationCounts` (Subtask 9).
- **Review Coverage is omitted from production** (Subtask 11) \u2014 already true today; nothing renders it.
  Just don't add it.
- **Export reuses the existing `GET /analyses/{analysis_id}/export`** (Subtask 12) \u2014 already correctly
  implemented. Guest export is blocked by the in-memory-only job gap above, to be reported rather than
  worked around.

## I. Update (Dec 2) — commit `cf4ca96`, "Backend VE", merged from `feature/analysis-jobs-frontend`

Supersedes gap #1 below. Re-running `git log HEAD..origin/feature/analysis-jobs-frontend --oneline`
surfaced one new commit not yet merged into this branch, now merged:

```text
cf4ca96 Backend VE
```

**BE-RESULTS-03 (finding verification).** **Implemented.** `backend/app/llm/verification.py` adds
`classify_issue()`/`classify_project_issue()`, a pure, deterministic classifier (never driven by the
model or by severity) that assigns every `Issue`/`ProjectIssue` a `verification_status` of
`verified | review | unverified`. `backend/app/pipeline.py` calls it for every model finding and marks
every static finding `verified` outright. `ProjectReviewResult`/`ReviewResponse` expose a computed
`verificationCounts` total. Persisted via `issue_rows`/`project_issue_rows` → `verification_status`
column, added by the new `backend/sql/finding_verification.sql` migration (must be run once against
Supabase; inserts degrade gracefully and old/missing values read back as `unverified` otherwise).

**BE-RESULTS-04 (unified categories).** **Implemented.** `backend/app/llm/schemas.py` replaces the two
separate per-file/project-level category enums with one `FindingCategory`
(`security, performance, logic, complexity, naming, style, best_practice, dependencies, duplication,
architecture, consistency, other`); `FILE_CATEGORIES`/`PROJECT_CATEGORIES` now only constrain which
subset each model call is offered. `normalize_category()` maps model synonyms onto the canonical set,
falling back to `other`. `ProjectReviewResult`/`ReviewResponse` expose a computed `issuesByCategory` total.

Frontend: `VerificationStatusPanel`, `CategoriesPanel`, and a new `VerificationChip` component
(`frontend/src/components/new-analysis/verification-chip.tsx`) were rewired in `results-page.tsx` to
consume `result.verificationCounts`/`result.issuesByCategory`. Backend contract tests:
`backend/tests/test_results_contract.py` (446 lines — classification rules, API contract/camelCase,
persistence round-trip, missing-column fallback). Frontend/e2e: `categories-panel.test.tsx`,
`verification-status-panel.test.tsx`, `results-page.placeholders.test.tsx`,
`frontend/e2e/guest.spec.ts`, `frontend/e2e/history-and-export.spec.ts`, `frontend/e2e/mobile.spec.ts`.

## H. Remaining genuine gaps after this reconciliation

1. ~~`VerificationStatusPanel` and `CategoriesPanel` are live in production today with hardcoded fixture
   data.`~~ **Resolved by commit `cf4ca96`** (see section I above) — both now render real backend data
   (Subtasks 9–10 are complete, not remaining work).
2. **Guest/anonymous analyses are never persisted to the database**, by design (`repository.py`: returns
   `None` analysis_id for an anonymous caller; every `/analyses/*` history/export route requires
   `current_user`). BE-ANALYSIS-01/02 now give a guest device-scoped access to their *own in-memory job*
   (poll, cancel, read result) for as long as it's kept (`JOB_TTL_SECONDS`), which is a real improvement,
   but a guest's result still can't be listed later, re-fetched after that window, or exported. This is a
   backend product decision (e.g. a device-id-scoped persisted record) still needed if guest history/export
   is wanted — not something the frontend can add on its own.
3. **`backend/sql/finding_verification.sql` must be run against the Supabase database(s) in use** (dev,
   staging, prod as applicable) for verification status to survive a save. This is an operational
   follow-up for this ticket, not a code change.

---

# TDD / Git Workflow

Complete one subtask at a time.

For each subtask:

1. Inspect the current frontend implementation and actual backend contract.
2. Write the focused failing test.
3. Run the test and confirm the expected failure.
4. STOP.
5. Stage only the files modified for that red phase.
6. Commit and push the red phase.
7. Implement the minimum passing integration.
8. Run focused tests.
9. Run TypeScript and lint validation as appropriate.
10. STOP.
11. Stage only the relevant modified files.
12. Commit and push the green phase.
13. Continue only after the current subtask is complete.

Do not use `git add .`.

Do not batch unrelated integration changes.

Before starting Subtask 1, audit the actual backend routes and schemas implemented by BE-ANALYSIS-01/02 and BE-RESULTS-01/02 and report the exact endpoint/type mapping. Do not rely on older ticket suggestions if the implementation differs.
