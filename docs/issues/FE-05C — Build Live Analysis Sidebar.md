# FE-05C — Build Live Analysis Sidebar

## Issue metadata
- Type: Story
- Priority: Medium
- GitHub: #80
- Estimate: 2 points
- Status: Done

## User Story

As a Verify user watching an analysis run, I want a sidebar that shows live signals about what the engine is doing, the context of the project being analyzed, and a clear way to cancel, so that I have confidence in what's happening and control over the run without leaving the page.

## Reference Screenshot

![Verify — Analyzing](Verify%20%E2%80%94%20Analyzing.png)

The right-hand sidebar in this screenshot is the target for this ticket: a "Live signals" card (with a "LIVE" badge and a monospace trace line), an "Analysis context" card (Project/Framework/Started/Estimated remaining), and an outlined "Cancel analysis" button with the "You can safely leave this page." note below it.

## Clarifications (resolved before implementation)

1. **Inner-content only — no duplicate card chrome.** `AnalysisProgressLayout` (FE-05A) already owns the outer `<section>`/card chrome and `<h2>` headings for Live Signals, Analysis Context, and Cancel, and takes raw `ReactNode` content via its `liveSignals`/`analysisContext` slots. `LiveSignalsCard` and `AnalysisContextCard` must not duplicate those wrappers — they render only the content that would fill those existing slots.
2. **Standalone only — no page wiring in this ticket.** As with FE-05B, FE-05C builds standalone, unit-tested components only. `analysis-page.tsx` is not modified in this ticket; wiring these components into the live Analysis page (replacing the current inline project/framework/started `dl` and outline Cancel button) is a future, separately-scoped ticket. For isolated review while implementing the design, a temporary preview route such as `/dev/live-analysis-sidebar` may render the combined FE-05B/FE-05C composition on its own page, but this preview is strictly non-production and not considered part of the real page wiring.
3. **`CancelAnalysisButton` is a controlled component.** It accepts `isCancelling?: boolean` as a prop from its parent rather than managing its own async/cancelling state internally — this keeps it a pure presentation component and avoids inventing a backend cancellation flow (none exists today) that would need refactoring later. While `isCancelling` is `true`, the button is disabled and may render a "Cancelling…" label.
4. **Purely presentational, caller-supplied data.** None of the Live Signals metrics (files indexed, lines inspected, data-flow paths, rules evaluated, trace text) or the Analysis Context's estimated-remaining value exist in the backend/pipeline today. All are optional props on their respective components — FE-05C does not compute, fetch, simulate, or invent any of these values, and components degrade cleanly when some or all are missing.

## Components

```text
LiveSignalsCard.tsx
AnalysisContextCard.tsx
CancelAnalysisButton.tsx
```

## Live Signals

`LiveSignalsCard` displays metrics such as:

```text
Files indexed       3 / 3
Lines inspected     1,842
Data-flow paths     47
Rules evaluated     186
```

Optional activity line:

```text
Tracing req.body.email → db.query()
```

Use monospace styling for technical traces.

## Analysis Context

`AnalysisContextCard` displays:

```text
Project               Authentication Service
Framework             Node.js / NestJS
Started               10:42:18
Estimated remaining   ~38 sec
```

## Cancel Area

`CancelAnalysisButton`:

- outlined Cancel analysis button
- explanatory note: "You can safely leave this page."

```ts
interface CancelAnalysisButtonProps {
  onCancel: () => void;
  /** Owned by the parent (Clarification 3) — disables the button and may swap the label to "Cancelling…" while true. */
  isCancelling?: boolean;
}
```

## Acceptance Criteria

- [x] Live metrics render from data, not hardcoded display markup.
- [x] Missing metrics degrade gracefully.
- [x] Technical trace text uses technical/monospace styling.
- [x] Project context uses values carried from New Analysis when available.
- [x] Estimated time can be omitted when unavailable.
- [x] Cancel button has accessible name and clear destructive intent.
- [x] Cancel action is disabled while `isCancelling` is `true` (parent-controlled).
- [x] Sidebar cards maintain correct vertical spacing/alignment.

## Subtasks

1. Test and build `LiveSignalsCard` metric rendering (including graceful handling of missing metrics).
2. Test and build the optional monospace technical trace line within `LiveSignalsCard`.
3. Test and build `AnalysisContextCard` (including optional estimated-remaining omission).
4. Test and build `CancelAnalysisButton` (accessible name, destructive intent, parent-controlled `isCancelling` disabled state).
5. Compose the three components together in a standalone sidebar composition (unit/visual test only, no `analysis-page.tsx` wiring) with correct vertical spacing/alignment.
6. Add a status-aware badge next to the Live Signals heading (green "LIVE" while running, non-green "CANCELLED"/"FAILED" once the analysis stops being live), matching the reference screenshot's green dot + "LIVE" label.
7. Add a decorative icon to the left of the optional trace line, matching the reference screenshot's purple node icon.
8. Remove the card chrome around the Cancel area (button + note render unwrapped, as in the reference screenshot) and color the Analysis Context's estimated-remaining value with the purple accent used elsewhere for in-progress state.

## Mandatory Copilot workflow: TDD + Git Checkpoint Protocol

Apply this protocol to every subtask, one subtask at a time, in order.

### Required sequence per subtask
1. Add/update the failing test first.
2. Run the focused test and confirm the expected failure (red).
3. Stop. Stage only the files modified for this red step (never `git add .`).
4. Commit: `FE-05C subtask N (red): <summary>`.
5. Push the current feature branch.
6. Update this issue with the red checkpoint.
7. Stop again before implementing.
8. Implement the minimum production change to pass the test (green).
9. Re-run the focused tests, then the full frontend suite, type-check, and lint.
10. Stop. Stage only the files modified for this green step.
11. Commit: `FE-05C subtask N (green): <summary>`.
12. Push the current feature branch.
13. Update this issue with the green checkpoint.
14. Stop again before beginning the next subtask.

Repeat the red → stop → commit/push, green → stop → commit/push cycle for any subsequent refinement or review fix within a subtask. Never batch unrelated subtasks into one commit, and never use `git add .`.

## Implementation Progress

- [x] Subtask 1 — Test and build `LiveSignalsCard` metric rendering
  - Red: added `live-signals-card.test.tsx` covering all-four-metrics rendering, graceful no-metrics rendering (no rows, no throw), partial-metrics rendering (only supplied metrics shown), and the `filesIndexed` fraction display. Confirmed failing for the expected reason (`TS2307` module-not-found for `live-signals-card.tsx`, which doesn't exist yet).
  - Commit: `FE-05C subtask 1 (red): Add failing tests for LiveSignalsCard metric rendering`
  - Push: `feature/FE-05C`
  - Green: implemented `live-signals-card.tsx` as inner-content-only (no section/heading wrapper, per Clarification 1), rendering a `<dl>` of only the metrics actually supplied (`filesIndexed`, `linesInspected`, `dataFlowPaths`, `rulesEvaluated`), each omitted entirely when undefined. All 4 new tests pass; full suite (716/716), `tsc -b`, and ESLint (no warnings) pass with no regressions.
  - Commit: `FE-05C subtask 1 (green): Implement LiveSignalsCard metric rendering`
  - Push: `feature/FE-05C`
- [x] Subtask 2 — Test and build the optional monospace technical trace line
  - Red: extended `live-signals-card.test.tsx` with a `trace` prop case (monospace class, text rendered) and a no-trace case (no trace element). Confirmed failing for the expected reason (`TS2322` — `trace` prop doesn't exist on `LiveSignalsCardProps` yet).
  - Commit: `FE-05C subtask 2 (red): Add failing tests for LiveSignalsCard trace line`
  - Push: `feature/FE-05C`
  - Green: added the optional `trace?: string` prop, rendered as a `font-mono text-xs text-subtle` line below the metrics (truncated, top-bordered), omitted entirely when not supplied. All 6 tests in the file pass; full suite (718/718), `tsc -b`, and ESLint (no warnings) pass with no regressions.
  - Commit: `FE-05C subtask 2 (green): Implement LiveSignalsCard monospace trace line`
  - Push: `feature/FE-05C`
- [x] Subtask 3 — Test and build `AnalysisContextCard`
  - Red: added `analysis-context-card.test.tsx` covering all-four-rows rendering (project, framework, formatted `startedAt`, estimated remaining), a "Not specified" fallback for missing project/framework, and omission of the Estimated remaining row when unavailable. Confirmed failing for the expected reason (`TS2307` module-not-found for `analysis-context-card.tsx`, which doesn't exist yet).
  - Commit: `FE-05C subtask 3 (red): Add failing tests for AnalysisContextCard`
  - Push: `feature/FE-05C`
  - Green: implemented `analysis-context-card.tsx` as inner-content-only (Clarification 1), rendering Project/Framework (with existing AnalysisPage's "Not specified" fallback convention) and a formatted `Started` time always, plus an optional `estimatedRemaining` row omitted entirely when not supplied. Distinct from the New Analysis page's editable `ProjectContextCard` — this is a read-only summary. All 3 new tests pass; full suite (721/721), `tsc -b`, and ESLint (no warnings) pass with no regressions.
  - Commit: `FE-05C subtask 3 (green): Implement AnalysisContextCard`
  - Push: `feature/FE-05C`
- [x] Subtask 4 — Test and build `CancelAnalysisButton`
  - Red: added `cancel-analysis-button.test.tsx` covering the enabled/accessible-name case, `onCancel` firing on click, the `isCancelling`-disabled/"Cancelling…" case, `onCancel` not firing while disabled, destructive-intent styling, and the explanatory note. Confirmed failing for the expected reason (`TS2307` module-not-found for `cancel-analysis-button.tsx`, which doesn't exist yet).
  - Commit: `FE-05C subtask 4 (red): Add failing tests for CancelAnalysisButton`
  - Push: `feature/FE-05C`
  - Green: implemented `cancel-analysis-button.tsx` as inner-content-only (Clarification 1): an outlined `Button` with destructive-intent border/text styling and an `X` icon, disabled while the parent-controlled `isCancelling` prop (Clarification 3) is `true` (swapping the label to "Cancelling…"), plus the "You can safely leave this page." note below it. All 6 new tests pass; full suite (727/727), `tsc -b`, and ESLint (no warnings) pass with no regressions.
  - Commit: `FE-05C subtask 4 (green): Implement CancelAnalysisButton`
  - Push: `feature/FE-05C`
- [x] Subtask 5 — Compose the standalone live analysis sidebar
  - Red: added `live-analysis-sidebar.test.tsx` covering full-props rendering of all three sections in order, omission of the Live Signals section when no metrics/trace are supplied, vertical-spacing classes (`flex-col`/`gap-4`) on the container, and the composed Cancel button correctly reflecting `isCancelling`. Confirmed failing for the expected reason (`TS2307` module-not-found for `live-analysis-sidebar.tsx`, which doesn't exist yet).
  - Commit: `FE-05C subtask 5 (red): Add failing tests for LiveAnalysisSidebar composition`
  - Push: `feature/FE-05C`
  - Green: implemented `live-analysis-sidebar.tsx`, composing `LiveSignalsCard`, `AnalysisContextCard`, and `CancelAnalysisButton` inside a `flex flex-col gap-4` container, each wrapped in its own card chrome (since this standalone composition isn't nested inside `AnalysisProgressLayout`'s existing slots) and omitting the Live Signals section entirely when no metrics/trace are supplied. Not wired into `analysis-page.tsx` or `AnalysisProgressLayout` (Clarification 2) — standalone and unit-tested only. All 4 new tests pass; full suite (731/731), `tsc -b`, and ESLint (no warnings) pass with no regressions. This completes all five subtasks and satisfies every acceptance criterion as a standalone, unit-tested component set.
  - Commit: `FE-05C subtask 5 (green): Implement LiveAnalysisSidebar standalone composition`
  - Push: `feature/FE-05C`
- [x] Subtask 6 — Add a status-aware Live Signals badge
  - Red: extended `live-analysis-sidebar.test.tsx` with cases for a green "LIVE" badge (default/`status="running"`) with a `bg-success`-styled dot, and non-green "CANCELLED"/"FAILED" badges (via a new `status` prop) whose dots are not green, asserting the badge heading stays a sibling of (not nested inside) the `h2` so its accessible name remains exactly "Live Signals". Confirmed failing for the expected reason (`TS2322` — `status` prop doesn't exist on `LiveAnalysisSidebarProps` yet).
  - Commit: `FE-05C subtask 6 (red): Add failing tests for status-aware Live Signals badge`
  - Push: `feature/FE-05C`
  - Green: added a `status?: "running" | "cancelled" | "failed"` prop (defaulting to `"running"`) to `LiveAnalysisSidebar`, rendering a badge beside the Live Signals heading using the existing `success`/`subtle`/`destructive` design tokens (the same pattern as `PrivacyBadge`): green "LIVE" dot+label while running, gray "CANCELLED", or red "FAILED" otherwise — so the dot's color never implies progress that isn't happening. All 7 tests in the file pass; full suite (734/734), `tsc -b`, and ESLint (no warnings) pass with no regressions.
  - Commit: `FE-05C subtask 6 (green): Add status-aware Live Signals badge (green/cancelled/failed)`
  - Push: `feature/FE-05C`
- [x] Subtask 7 — Add an icon to the left of the trace line
  - Red: extended `live-signals-card.test.tsx` with a case asserting a decorative (`aria-hidden`) `svg` icon exists inside the `live-signals-trace` element alongside the trace text. Confirmed failing for the expected reason (icon not present in the DOM yet).
  - Commit: `FE-05C subtask 7 (red): Add failing test for trace line icon`
  - Push: `feature/FE-05C`
  - Green: added lucide-react's `Share2` icon (closest match to the reference screenshot's small connected-node glyph) to the left of the trace text, colored `text-brand` to match the screenshot's purple tint, sized `size-3.5` and `aria-hidden`. All 7 tests in the file pass; full suite (735/735), `tsc -b`, and ESLint (no warnings) pass with no regressions.
  - Commit: `FE-05C subtask 7 (green): Add purple Share2 icon to left of trace line`
  - Push: `feature/FE-05C`
- [x] Subtask 8 — Match Cancel area chrome and estimated-remaining color to reference screenshot
  - Red: added a `live-analysis-sidebar.test.tsx` case asserting only one `.bg-surface-raised` card exists (Analysis Context) and the Cancel button has no `.bg-surface-raised` ancestor, plus an `analysis-context-card.test.tsx` case asserting the estimated-remaining value carries `text-brand-soft` while other rows don't. Confirmed failing for the expected reasons (an extra card section existed around Cancel; the estimated-remaining value used `text-foreground`).
  - Commit: `FE-05C subtask 8 (red): Add failing tests for cancel area chrome and purple estimated-remaining color`
  - Push: `feature/FE-05C`
  - Green: removed the `<section className="rounded-2xl border border-line bg-surface-raised p-5">` wrapper around `CancelAnalysisButton` in `LiveAnalysisSidebar` so the button and its note render directly on the sidebar with no surrounding card, matching the reference screenshot; changed `AnalysisContextCard`'s estimated-remaining value from `text-foreground` to `text-brand-soft` (the same purple used for in-progress/running state elsewhere, e.g. `analysis-stage-row.tsx`). All 12 tests across both files pass; full suite (737/737), `tsc -b`, and ESLint (no warnings) pass with no regressions.
  - Commit: `FE-05C subtask 8 (green): Remove Cancel area card chrome, color estimated remaining purple`
  - Push: `feature/FE-05C`
