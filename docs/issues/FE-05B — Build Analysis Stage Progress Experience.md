# FE-05B — Build Analysis Stage Progress Experience

## Issue metadata
- Type: Story
- Priority: High
- GitHub: #77
- Estimate: 3 points
- Status: Done

## User Story

As a Verify user watching an analysis run, I want to see which stages have finished, which is running, and which are still queued so that I understand exactly where the review currently stands instead of a single indeterminate spinner.

## Relationship to FE-05A

FE-05A's Scope Decision 1 explicitly deferred real stage-by-stage progress because the backend review pipeline (`backend/app/pipeline.py`) runs synchronously with no stage/progress events surfaced to callers, and left `AnalysisProgressLayout` extensible for a future progress card. FE-05B builds that future card as **presentational components driven entirely by a supplied progress model** (props in, nothing fetched) — it does not add a backend streaming/progress endpoint and does not replace `AnalysisProgressLayout`'s existing indeterminate state in `AnalysisPage`. Wiring these components to a real backend progress feed is out of scope and would be a separate, explicitly-scoped ticket.

## Clarifications (resolved before implementation)

1. **Standalone components only.** Build FE-05B as standalone reusable components with unit tests only. Do not mount them into the live `AnalysisPage` yet and do not wire them with mock/timed stage data — no timers, no simulated stage transitions. This keeps FE-05B aligned with FE-05A's decision that the current synchronous backend does not support real in-flight stage progress.
2. **Percentage is caller-supplied, not derived.** `AnalysisProgressCard` takes `progressPercent: number` directly as a prop. The component does not compute a percentage from stage statuses using an invented weighting formula — a future backend progress contract may calculate progress differently, so the component stays presentation-focused.
3. **"Stages underway" is a derived UI summary.** `AnalysisProgressCard` counts non-pending stages (`completed` + `running` + `queued`) from the supplied `stages` array to render "X of Y stages underway". This is allowed (unlike the percentage) because it is a simple summary of explicit, already-known stage states, not a fabricated progress estimate.
4. **No hardcoded stage descriptions.** `description` is an optional field on `AnalysisStage`, supplied by the caller (or omitted) — components do not ship invented default copy for the six stages.

## Components

```text
AnalysisProgressCard.tsx
AnalysisProgressBar.tsx
AnalysisStageList.tsx
AnalysisStageRow.tsx
```

## Stages shown in design

```text
Parsing & indexing
Static analysis
Security review
Complexity & maintainability
Standards & best practices
Preparing findings
```

## Supported States

```ts
type AnalysisStageStatus =
  | "completed"
  | "running"
  | "queued"
  | "pending";

type AnalysisStage = {
  id: string;
  name: string;
  status: AnalysisStageStatus;
  description?: string;
  duration?: string;
};
```

## Each Stage Row Shows

- state icon
- stage name
- short description
- duration or status label

Examples:

```text
✓ Parsing & indexing                    12.4s
✓ Static analysis                      28.1s
◌ Security review                     Running
◌ Complexity & maintainability         Queued
  Standards & best practices           Pending
  Preparing findings                   Pending
```

## Progress Header

Shown above the stage list (inside `AnalysisProgressCard`, alongside `AnalysisProgressBar`):

- analysis label, e.g. `Deep analysis`
- stage progress, e.g. `4 of 6 stages underway`
- percentage, e.g. `64%`
- horizontal progress bar

`4 of 6 stages underway` counts stages whose status is not `pending` (i.e. `completed` + `running` + `queued`), derived from the supplied `stages` array (Clarification 3). The percentage itself is a `progressPercent: number` prop supplied directly by the caller, not derived from stage statuses (Clarification 2).

## Subtasks

1. Test stage-state rendering.
2. Build reusable `AnalysisStageRow`.
3. Build stage list.
4. Build percentage/progress bar.
5. Connect component to analysis status model.

## Acceptance Criteria

- [x] All six stages render in defined order.
- [x] Completed, running, queued, and pending states are visually distinct.
- [x] State is not communicated only by color.
- [x] Completed stages may show duration.
- [x] Running stage clearly indicates active work.
- [x] Overall percentage updates from supplied progress state.
- [x] Progress bar exposes accessible progress semantics.
- [x] Unknown/missing durations do not break layout.
- [x] Long stage descriptions remain contained.

## Mandatory Copilot workflow: TDD + Git Checkpoint Protocol

Apply this protocol to every subtask, one subtask at a time, in order.

### Required sequence per subtask
1. Add/update the failing test first.
2. Run the focused test and confirm the expected failure (red).
3. Stop. Stage only the files modified for this red step (never `git add .`).
4. Commit: `FE-05B subtask N (red): <summary>`.
5. Push the current feature branch.
6. Update this issue with the red checkpoint.
7. Stop again before implementing.
8. Implement the minimum production change to pass the test (green).
9. Re-run the focused tests, then the full frontend suite, type-check, and lint.
10. Stop. Stage only the files modified for this green step.
11. Commit: `FE-05B subtask N (green): <summary>`.
12. Push the current feature branch.
13. Update this issue with the green checkpoint.
14. Stop again before beginning the next subtask.

Repeat the red → stop → commit/push, green → stop → commit/push cycle for any subsequent refinement or review fix within a subtask. Never batch unrelated subtasks into one commit, and never use `git add .`.

## Implementation Progress

- [x] Subtask 1 — Test stage-state rendering
  - Red: added `analysis-stage.test.tsx` covering `getStageStatusText` (completed-with-duration, completed-missing-duration fallback, running/queued/pending labels, duration ignored for non-completed statuses) and `StageStatusIcon` (hidden icon per status, animated running icon, no icon for pending, visually distinct icon per status). Confirmed failing for the expected reason (`TS2307` module-not-found for `analysis-stage.tsx`, which doesn't exist yet).
  - Commit: `FE-05B subtask 1 (red): Add failing tests for stage-state text/icon rendering primitives`
  - Push: `feature/FE-05B`
  - Green: implemented `analysis-stage.tsx` with the shared `AnalysisStageStatus`/`AnalysisStage` types, `STAGE_STATUS_LABEL`, `getStageStatusText` (duration-or-label fallback), and `StageStatusIcon` (aria-hidden `Check`/`Loader2`(spinning)/`Circle`/no-icon per status). All 10 new tests pass; full suite (685/685) and `tsc -b` pass with no regressions; lint shows only the same pre-existing `react-refresh/only-export-components` warning pattern already present in `severity-chip.tsx`.
  - Commit: `FE-05B subtask 1 (green): Implement stage-state text/icon rendering primitives`
  - Push: `feature/FE-05B`
- [x] Subtask 2 — Build reusable `AnalysisStageRow`
  - Red: added `analysis-stage-row.test.tsx` covering name/description/duration rendering, the completed-missing-duration fallback, running/queued/pending labels and icons, a `data-status` attribute per status for distinct styling, graceful rendering with no description, long-description containment, and icon `aria-hidden` paired with visible status text. Confirmed failing for the expected reason (`TS2307` module-not-found for `analysis-stage-row.tsx`, which doesn't exist yet).
  - Commit: `FE-05B subtask 2 (red): Add failing tests for AnalysisStageRow`
  - Push: `feature/FE-05B`
  - Green: implemented `analysis-stage-row.tsx`, composing `StageStatusIcon`/`getStageStatusText` with the stage name, optional truncated description, a `data-status` attribute, and an sr-only `(Completed)` label paired with a visible duration so state is never color/icon-only. All 9 new tests pass; full suite (694/694), `tsc -b`, and ESLint (no warnings) pass with no regressions.
  - Commit: `FE-05B subtask 2 (green): Implement AnalysisStageRow`
  - Push: `feature/FE-05B`
- [x] Subtask 3 — Build stage list
  - Red: added `analysis-stage-list.test.tsx` covering all-six-render-in-supplied-order, order-preserved-rather-than-sorted, an empty-array no-throw case, and an ordered-list (`<ol>`) container. Confirmed failing for the expected reason (`TS2307` module-not-found for `analysis-stage-list.tsx`, which doesn't exist yet).
  - Commit: `FE-05B subtask 3 (red): Add failing tests for AnalysisStageList`
  - Push: `feature/FE-05B`
  - Green: implemented `analysis-stage-list.tsx`, mapping supplied `AnalysisStage[]` to `AnalysisStageRow`s inside an `<ol>` in the exact supplied order (no sorting/reinterpretation). All 4 new tests pass; full suite (698/698), `tsc -b`, and ESLint (no warnings) pass with no regressions.
  - Commit: `FE-05B subtask 3 (green): Implement AnalysisStageList`
  - Push: `feature/FE-05B`
- [x] Subtask 4 — Build percentage/progress bar
  - Red: added `analysis-progress-bar.test.tsx` covering accessible progress semantics (`role="progressbar"`, `aria-valuenow/min/max`), the fill width reflecting `progressPercent`, and clamping of out-of-range values (>100 and negative) so the bar never overflows or breaks layout. Confirmed failing for the expected reason (`TS2307` module-not-found for `analysis-progress-bar.tsx`, which doesn't exist yet).
  - Commit: `FE-05B subtask 4 (red): Add failing tests for AnalysisProgressBar`
  - Push: `feature/FE-05B`
  - Green: implemented `analysis-progress-bar.tsx`, a presentational `role="progressbar"` bar that clamps the caller-supplied `progressPercent` to [0, 100] and sets the fill's inline `width`. All 4 new tests pass; full suite (702/702), `tsc -b`, and ESLint (no warnings) pass with no regressions.
  - Commit: `FE-05B subtask 4 (green): Implement AnalysisProgressBar`
  - Push: `feature/FE-05B`
- [x] Subtask 5 — Connect component to analysis status model
  - Red: added `analysis-progress-card.test.tsx` covering label/percentage header text, "4 of 6 stages underway" derived from mixed stage statuses, "0 of N stages underway" for an all-pending model, the progress bar reflecting the exact caller-supplied `progressPercent` (not a derived value), all six stages rendering in order via the stage list, and distinct `data-status` values confirming completed/running/queued/pending remain visually distinguishable through the composed card. Confirmed failing for the expected reason (`TS2307` module-not-found for `analysis-progress-card.tsx`, which doesn't exist yet).
  - Commit: `FE-05B subtask 5 (red): Add failing tests for AnalysisProgressCard`
  - Push: `feature/FE-05B`
  - Green: implemented `analysis-progress-card.tsx`, rendering the label and the caller-supplied `progressPercent` in the header, deriving "X of Y stages underway" from the supplied `stages` array (non-`pending` count), passing `progressPercent` straight through to `AnalysisProgressBar` unmodified, and rendering `AnalysisStageList` below. All 6 new tests pass; full suite (708/708), `tsc -b`, and ESLint (no warnings) pass with no regressions. This completes all five subtasks and satisfies every acceptance criterion as a standalone, unit-tested component set (Clarification 1) — no backend wiring or mock/timed data was added.
  - Commit: `FE-05B subtask 5 (green): Implement AnalysisProgressCard connected to the analysis status model`
  - Push: `feature/FE-05B`
