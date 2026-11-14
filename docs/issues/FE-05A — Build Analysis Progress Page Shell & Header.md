# FE-05A — Build Analysis Progress Page Shell & Header

## Issue metadata
- Type: Story
- Priority: High
- GitHub: #73
- Estimate: 2 points
- Status: Not started

## User Story

As a Verify user, I want a clear analysis-progress page so that I know Verify is actively reviewing my code and where the process currently stands.

## Clarifications (resolved before implementation)

These reconcile the ticket's component list with what already exists in the codebase (built during FE-04C/FE-04G/FE-NAV-04) and supersede any conflicting detail elsewhere in this ticket.

1. **`AnalysisPage` already exists.** `frontend/src/components/new-analysis/analysis-page.tsx` is already the live Analysis stage of the Input → Analysis → Results flow (wired into `AnalysisFlow`). **Extend it — do not recreate it.** Its current single-column progress section (progress bar, elapsed time, draft summary, retry/cancel actions) becomes the "Analysis Progress" content in the new two-column layout.
2. **Do not build a new `AnalysisPageHeader`.** `AnalysisStageLayout` (`frontend/src/components/new-analysis/analysis-stage-layout.tsx`) already composes the eyebrow + workflow stepper (`FlowContext`) and the title/subtitle/`PrivacyBadge` header row, and is already used by `AnalysisPage` with `currentStep="analysis"`. Extend `AnalysisStageLayout` (or the header row it renders) only to add the new right-aligned `AnalysisStatusBadge`; do not duplicate its title/subtitle/eyebrow/stepper logic inside a separate header component (see Acceptance Criteria).
3. **Breadcrumb is already correct.** `Breadcrumb` (FE-NAV-04) is route-driven from `AppShell`/`WorkspaceHeader` and already renders `Workspace > Code Review` for the `/new-analysis` route that `AnalysisFlow` (and therefore the Analysis stage) renders under. No new breadcrumb work is required — add a regression test only.
4. **`WorkflowStepper` already supports all three states.** `WorkflowStep`/`WorkflowStepper` (FE-04C) already implement `"completed" | "current" | "inactive"` with `aria-current="step"` on the current step and non-color status cues (check icon + sr-only text for completed, accent styling for current). Because `WorkflowStepper` derives status from index vs. `currentStep`, passing `currentStep="analysis"` already marks Input completed, Analysis current, and Results inactive automatically. This subtask is verification (add tests confirming this page renders that contract), not new stepper implementation.
5. **New components for this ticket are therefore:**
   - `AnalysisStatusBadge` — new. Right-aligned status indicator (e.g. "Analysis in progress") that pairs an icon and text label with its color so status is never color-only. Visually distinct from the existing `PrivacyBadge` (which continues to show "Private by default").
   - `AnalysisProgressLayout` — new. Desktop two-column grid: left column renders the existing Analysis Progress content (from `AnalysisPage`); right column stacks `Live Signals`, `Analysis Context`, and `Cancel Analysis` as separate cards. Collapses to a single column below the desktop breakpoint.
6. **Sidebar card content is scoped by a backend audit, not assumption.** The backend was inspected (`backend/app/routes/review.py`, `backend/app/pipeline.py`, `backend/app/llm/schemas.py`, `backend/app/db/models.py`, `backend/main.py`) before deciding what to mock. Findings: `/review`, `/review/file`, and `/review/project` are synchronous — one request in, one full `ReviewResult`/`ProjectReviewResult` out — with no job/analysis-id-before-completion, no status/progress/cancel endpoint, and no WebSocket/SSE. `analysis_id` only exists *after* save, for history lookup (`GET /analyses/{id}`), not as a pollable in-flight job. See the Backend Capability Audit table below for the per-field breakdown that drives what each card can show.
   - **Live Signals** — show only what's real: a static files-submitted count (known client-side from the draft, before the request even starts) and the existing elapsed-time/indeterminate progress bar. Do not fabricate "lines inspected", "data-flow paths", "rules evaluated", or the trace line — the backend has no equivalent data (see audit).
   - **Analysis Context** — real `ProjectContext` fields (`projectName`, `framework`) plus the existing draft summary (`describeDraft`) and, for multi-file uploads, the file list. Add a real client-recorded `started` timestamp (captured when `AnalysisFlow.start()` moves to the `"analysis"` stage). Omit "estimated remaining" — there is no historical-duration data to base an estimate on.
   - **Cancel Analysis** — the existing cancel action (`AbortController`-based) and retry/"sign in to continue" affordances when `error`/`capReached` are set. No backend cancel endpoint exists or is needed: there is no server-side job to cancel, only an in-flight HTTP request to drop.
   Real stage-by-stage progress (parsing → static analysis → security review → ... → preparing findings) and an overall `%` are out of scope for this ticket: the pipeline runs those steps synchronously inside one request with no progress events surfaced to the caller. Treat any stage/percent UI here as explicitly placeholder, and raise backend progress-streaming as a separate, explicitly-scoped ticket if product wants it — do not build timed/fake progress to simulate it in FE-05A.

## Scope Decisions (final — confirmed, supersedes the Figma design where they conflict)

These answer the Backend Capability Audit above and are final for this ticket; do not re-litigate them mid-implementation.

1. **No real or simulated progress sequencing.** The backend is synchronous and exposes no stage progress, percentages, or in-flight telemetry. Do not add timers, fake stage transitions, fake percentages, or mock orchestration. The Figma design's 6-stage progress list is simplified/deferred — show a single indeterminate "Analysis Progress" state (existing progress bar + elapsed time from `AnalysisPage`), not a fabricated stage checklist.
2. **Live Signals shows only real values, or is omitted.** Do not invent/simulate data-flow paths, rules evaluated, live trace messages, or in-flight line counts. Show only the files-submitted count where applicable (e.g. multi-file project uploads); for single-file/snippet drafts with no real signal to show, omit the Live Signals card entirely rather than rendering it empty.
3. **Analysis Context fields:** `Project` = existing `ProjectContext.projectName`; `Framework` = existing `ProjectContext.framework`; `Started` = client-derived timestamp captured when the Analysis stage begins; `Estimated remaining` is omitted — no fake countdown/ETA.
4. **No system-status or notification controls.** "All systems operational" and the bell/notification icon are out of scope — do not add them in FE-05A.
5. **No `PrivacyBadge` on the Analysis stage.** Render only the new `AnalysisStatusBadge` ("Analysis in progress") in its place; `PrivacyBadge` continues to apply to the Input stage only.
6. **Cancel Analysis calls the existing `onCancel` behavior** — abort the in-flight request via the existing `AbortController` and return to Input. No confirmation dialog, no backend cancellation endpoint, in FE-05A.
7. **Narrow-screen stacking order:** Analysis Progress (in-progress state) → Live Signals (only if real supported values are available) → Analysis Context → Cancel Analysis.
8. **Document, don't build, future telemetry.** Note in this ticket that the Figma design includes future-state telemetry the current synchronous backend cannot support yet. Keep `AnalysisProgressLayout`'s component/card structure extensible (e.g. a card can be added/swapped later) so real progress telemetry can be slotted in later without a redesign — but do not create a backend dependency, contract, or follow-up ticket as part of this ticket.

## Backend Capability Audit

| Feature | Backend exists? | Frontend wired? | Action for FE-05A |
| --- | --- | --- | --- |
| Stage-by-stage progress | No — pipeline runs parse/graph/static-findings/LLM review steps synchronously inside one request (`backend/app/pipeline.py`); no stage enum or progress event is ever emitted to the caller. | No | Placeholder/out of scope. Do not fake timed stages; flag for a separate backend-streaming ticket if desired. |
| Overall % | No — no progress/percentage field anywhere in `ReviewResult`/`ProjectReviewResult` (`backend/app/llm/schemas.py`). | No | Placeholder/out of scope for this ticket. |
| Live signals (files indexed / lines inspected / data-flow paths / rules evaluated / trace line) | Partial — file count is known client-side upfront; per-file `line_count` exists but only in the **final** `GraphNode` response (`backend/app/analysis/relations.py`), not mid-flight; "data-flow paths", "rules evaluated", and the trace line have no backend equivalent at all (reviews are LLM-driven, not a fixed rule count; the import graph models imports, not data-flow traces). | No | Show files-submitted count (real, known pre-request) + existing elapsed/indeterminate progress. Omit lines inspected/data-flow paths/rules evaluated/trace line — no data source. |
| Started time | Not tracked by the backend per-request (no request-start timestamp is returned). | No | **B** — trivial to add client-side: record `Date.now()` when `AnalysisFlow.start()` sets `stage` to `"analysis"`, then display it. |
| ETA / estimated remaining | No — no duration history or estimation anywhere in the backend. | No | Placeholder/out of scope. Do not fabricate a countdown. |
| Cancellation | No explicit cancel endpoint — nothing to cancel server-side since there's no job, only an LLM call made within the request. | Yes — `AnalysisFlow`/`AnalysisPage` already abort via `AbortController` and reset to the Input stage. | **A** — keep existing abort-based cancel behavior unchanged. |
| Structured findings (counts/severity/category/file+line refs) | Yes — `ProjectStats` (`total_files`, `failed_files`, `total_issues`, `issues_by_severity`, `issues_by_category`) and `Issue`/`IssueLocation` (file + line) already exist (`backend/app/llm/schemas.py`). CWE references and duration/completion metadata do **not** exist. | Primarily consumed by the existing Results stage, not this ticket. | **A/C** — counts/severity/category/file+line are real and already available once the request resolves; CWE refs and duration metadata are not available anywhere (out of scope). Not core to FE-05A's progress shell. |

## Components

```text
AnalysisPage.tsx            (existing — extend, do not recreate)
AnalysisPageHeader           (existing as AnalysisStageLayout's header row — extend with AnalysisStatusBadge only)
AnalysisProgressLayout.tsx  (new — desktop two-column grid)
AnalysisStatusBadge.tsx     (new)
```

## Design Requirements

Match the supplied Analysis design, simplified per the Scope Decisions above (no fabricated progress/telemetry):

- Reuse the existing Verify `AppShell`. No system-status/bell controls (Scope Decision 4).
- Breadcrumb remains: `Workspace > Code Review`.
- Eyebrow: `AI-ASSISTED CODE AUDIT`.
- Workflow stepper: Input = completed, Analysis = current, Results = inactive.
- Title example: `Analyzing Authentication Service`.
- Supporting copy summarizes the current analysis scope.
- Right-aligned status badge: `Analysis in progress` (`AnalysisStatusBadge`, replacing `PrivacyBadge` on this stage — Scope Decision 5).
- Analysis Progress is a single indeterminate state (existing progress bar + elapsed time), not the Figma design's 6-stage checklist or `%` (Scope Decision 1).

## Desktop Layout

Reference design:

![Analysis Progress page reference](./FE-05A%20analysis%20progress.png)

```text
Header / Workflow

┌────────────────────────────┬──────────────────────┐
│ Analysis Progress          │ Live Signals*        │
│                            ├──────────────────────┤
│                            │ Analysis Context     │
│                            ├──────────────────────┤
│                            │ Cancel Analysis      │
└────────────────────────────┴──────────────────────┘

* Live Signals renders only when a real supported value (e.g. files-submitted
  count) exists; otherwise it is omitted, not shown empty (Scope Decision 2).
```

Narrow screens stack single-column in this order: Analysis Progress → Live
Signals (if applicable) → Analysis Context → Cancel Analysis (Scope Decision 7).

## Subtasks

1. Add failing layout/header tests.
2. Build the Analysis page shell (`AnalysisProgressLayout` + `AnalysisStatusBadge`, wired into `AnalysisPage`).
3. Verify the existing workflow stepper supports completed/current/inactive states for this page (regression tests only — see Clarification 4).
4. Add the analysis status badge.
5. Integrate the page into analysis-stage routing/orchestration (`AnalysisFlow`).

## Acceptance Criteria

- [x] Analysis page uses the existing application shell.
- [x] Step 1 (Input) displays the completed state.
- [x] Step 2 (Analysis) displays `aria-current="step"`.
- [x] Step 3 (Results) remains inactive.
- [x] Project name appears in the title when available.
- [x] Status is communicated by text/icon as well as color.
- [x] Page does not duplicate New Analysis header logic unnecessarily.
- [ ] Desktop layout matches the supplied design proportions.
- [ ] No horizontal overflow.
- [x] No fake/timed stage-by-stage progress or overall `%` is rendered (Scope Decision 1).
- [x] Live Signals shows only real, available values (e.g. files-submitted count) and is omitted entirely when no real value applies — never rendered empty or with fabricated metrics (Scope Decision 2).
- [x] Analysis Context shows real `Project`/`Framework` (from `ProjectContext`) and a client-derived `Started` time; no estimated-remaining/ETA is rendered (Scope Decision 3).
- [x] No "All systems operational" status indicator or notification/bell control is added (Scope Decision 4).
- [x] `PrivacyBadge` does not render on the Analysis stage; `AnalysisStatusBadge` ("Analysis in progress") renders in its place (Scope Decision 5).
- [x] Cancel Analysis aborts via the existing `AbortController`-based `onCancel` and returns to Input, with no confirmation dialog and no backend cancel call (Scope Decision 6).
- [ ] Narrow/mobile layout stacks Analysis Progress → Live Signals (if applicable) → Analysis Context → Cancel Analysis, in that order (Scope Decision 7).

## Mandatory Copilot workflow: TDD + Git Checkpoint Protocol

Apply this protocol to every subtask, one subtask at a time, in order.

### Required sequence per subtask
1. Add/update the failing test first.
2. Run the focused test and confirm the expected failure (red).
3. Stop. Stage only the files modified for this red step (never `git add .`).
4. Commit: `FE-05A subtask N (red): <summary>`.
5. Push the current feature branch.
6. Update this issue with the red checkpoint.
7. Stop again before implementing.
8. Implement the minimum production change to pass the test (green).
9. Re-run the focused tests, then the full frontend suite, type-check, and lint.
10. Stop. Stage only the files modified for this green step.
11. Commit: `FE-05A subtask N (green): <summary>`.
12. Push the current feature branch.
13. Update this issue with the green checkpoint.
14. Stop again before beginning the next subtask.

Repeat the red → stop → commit/push, green → stop → commit/push cycle for any subsequent refinement or review fix within a subtask. Never batch unrelated subtasks into one commit, and never use `git add .`.

## Implementation Progress

- [x] Subtask 1 — Add failing layout/header tests
  - Red: added `analysis-status-badge.test.tsx` (new `AnalysisStatusBadge` component: text copy, icon-based status cue, brand-not-success color), `analysis-progress-layout.test.tsx` (new `AnalysisProgressLayout`: Analysis Progress/Live Signals/Analysis Context/Cancel Analysis composition, Live Signals omitted when no data, two-column-to-one-column breakpoint class, card stacking order), and `analysis-stage-layout.test.tsx` (new `badge` override prop on the existing `AnalysisStageLayout`, defaulting to `PrivacyBadge`). Confirmed failing for the expected reasons (`TS2307` module-not-found for the two new components; `TS2322` unknown `badge` prop for `AnalysisStageLayout`).
  - Commit: `FE-05A subtask 1 (red): Add failing tests for AnalysisStatusBadge, AnalysisProgressLayout, and AnalysisStageLayout badge override`
  - Push: `feature/FE-05A`
  - Green: implemented `analysis-status-badge.tsx` (brand-colored pill, spinning `Loader2` icon, "Analysis in progress" text), `analysis-progress-layout.tsx` (two-column `lg:grid-cols-[1fr_320px]` shell with Analysis Progress card on the left and stacked Live Signals/Analysis Context/Cancel Analysis cards on the right, Live Signals card omitted when not supplied), and added an optional `badge?: ReactNode` prop (default `<PrivacyBadge />`) to `analysis-stage-layout.tsx`. All 12 new tests pass; full suite (533/533) and `tsc -b` pass with no regressions.
  - Commit: `FE-05A subtask 1 (green): Implement AnalysisStatusBadge, AnalysisProgressLayout, and AnalysisStageLayout badge override`
  - Push: `feature/FE-05A`
- [x] Subtask 2 — Build Analysis page shell
  - Red: updated `analysis-page.test.tsx` with failing assertions for the `AnalysisStatusBadge`/no-`PrivacyBadge` header, the project-name-aware title (`Analyzing Authentication Service`), the Analysis Context card (real `Project`/`Framework`/`Started`), the Live Signals card (omitted for snippets, `"N files submitted"` for multi-file drafts), and the renamed `Cancel analysis` button. Confirmed 5 of 22 tests failed for the expected reason (component not yet wired).
  - Commit: `FE-05A subtask 2 (red): Add failing AnalysisPage integration tests for status badge, project-name title, Live Signals, Analysis Context, and Cancel analysis wiring`
  - Push: `feature/FE-05A`
  - Green: wired `AnalysisPage` into `AnalysisProgressLayout` (progress/error content on the left; Live Signals, Analysis Context, and a Cancel Analysis card with a `secondaryAction` slot for Try again/sign-in on the right), passed `badge={<AnalysisStatusBadge />}` to `AnalysisStageLayout`, added a self-captured `startedAt` (`useState(() => new Date())`), and added `cancelLabel`/`secondaryAction` props to `AnalysisProgressLayout` to host the existing retry/sign-in/edit-input affordances (Scope Decision 6). Updated `analysis-flow.test.tsx`'s one affected assertion (`"Cancel"` → `"Cancel analysis"`). All 22 `analysis-page.test.tsx` tests pass; full suite (538/538), `tsc -b`, and ESLint pass with no regressions.
  - Commit: `FE-05A subtask 2 (green): Wire AnalysisPage into AnalysisProgressLayout with AnalysisStatusBadge, project-name title, Live Signals, Analysis Context, and Cancel analysis action`
  - Push: `feature/FE-05A`
- [x] Subtask 3 — Verify workflow stepper completed/current/inactive states
  - Red: N/A — per Clarification 4, `WorkflowStep`/`WorkflowStepper` already derive status purely from `stepNumber` vs. `currentStep`, so no production change was anticipated; this subtask adds verification only.
  - Added `renders the full Input=completed, Analysis=current, Results=inactive workflow contract` to `analysis-page.test.tsx`, asserting Input has `(completed)` text and no `aria-current`, Analysis has `aria-current="step"` and no `(completed)` text, and Results has neither. Passed immediately with no production changes (539/539 full suite, `tsc -b` clean).
  - Commit: `FE-05A subtask 3: Add regression test verifying WorkflowStepper completed/current/inactive contract on the Analysis stage`
  - Push: `feature/FE-05A`
- [x] Subtask 4 — Add the analysis status badge
  - Red: N/A — `AnalysisStatusBadge` was already implemented in Subtask 1 and wired into `AnalysisStageLayout`/`AnalysisPage` in Subtask 2; this subtask verifies the result rather than adding new production code.
  - Added `communicates the AnalysisStatusBadge's status via text and an icon, not color alone` to `analysis-page.test.tsx`, confirming the badge renders with both the "Analysis in progress" text and an `aria-hidden` icon when mounted on the real Analysis stage (not just in `AnalysisStatusBadge`'s own isolated tests). Passed immediately with no production changes (540/540 full suite).
  - Commit: `FE-05A subtask 4: Verify AnalysisStatusBadge communicates status via text and icon on the Analysis stage`
  - Push: `feature/FE-05A`
- [x] Subtask 5 — Integrate into analysis-stage routing/orchestration
  - Red: N/A — `AnalysisFlow` already renders `AnalysisPage` unchanged for the `"analysis"` stage (no new props were needed: `startedAt` is self-contained within `AnalysisPage`), so this subtask verifies the full routed flow rather than adding new production code.
  - Added `shows the real project context on the Analysis stage once submitted from Input` to `analysis-flow.test.tsx`, confirming that project context entered on the Input stage (`Project name`, `Framework`) flows through `AnalysisFlow.start()` into the Analysis stage's title (`Analyzing Auth Service`) and Analysis Context card when driven through the full orchestration — not just when `AnalysisPage` is unit-tested in isolation with a hand-built draft. Passed immediately with no production changes (541/541 full suite, `tsc -b` and ESLint clean).
  - Commit: `FE-05A subtask 5: Verify Analysis stage reflects real project context when driven through AnalysisFlow routing`
  - Push: `feature/FE-05A`
