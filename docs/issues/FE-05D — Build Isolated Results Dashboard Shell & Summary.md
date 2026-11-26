## FE-05D — Build Isolated Results Dashboard Shell & Summary [#87](https://github.com/DeethyaMak/Verify/issues/87)

**Priority:** High  
**Estimate:** 3 points

### Reference

![Results Dashboard reference](./Verify%20%E2%80%94%20Results%20Dashboard.png)

(`docs/issues/Verify — Results Dashboard.png`)

### User Story

As a Verify user, I want a clear Results dashboard that summarizes a completed code analysis so that I can quickly understand the severity and scope of the findings.

### Scope Decision (revised)

The original scope below assumed the analysis/job contract wasn't wired up yet, so it called for an isolated page driven by fixture data. That backend contract and a real, live Results stage **already exist** (`ResultsPage`, `AnalysisResults`, `ProjectFindingsPanel`, etc. in `frontend/src/components/new-analysis/`, backed by `backend/app/llm/schemas.py`).

FE-05D remains **frontend-only and isolated**, but what "isolated" means is refined: it's now a **visual/layout restyle of the existing live Results page components**, developed and tested in isolation from the backend, rather than a brand-new standalone page fed only by fixtures:

- Restyle in place: reuse the existing `ResultsPage`/`AnalysisStageLayout`/`WorkflowStepper`/`AnalysisResults`/`ProjectFindingsPanel` components — do not remove or replace their existing real-data wiring, fix workflow, save-to-project flow, or reference-document notice. Do not build a parallel/duplicate "isolated" page.
- Stay frontend-only and isolated from the backend while implementing: do not modify the analysis API contract, polling flow, history endpoints, or backend models. Tests and any dev/story preview of the restyled components use typed fixture data (e.g. `frontend/src/test/fixtures`), not a live backend call, so the restyle can be built and verified without the backend running.
- Severity stays the real 3-tier model (`error` / `warning` / `info`, i.e. Pydantic `Severity` in `backend/app/llm/schemas.py`). The reference image's 4-tier Critical/High/Medium/Low treatment is adapted to **3** summary cards styled after the reference (icon + color, not color alone), not remapped or expanded to 4.
- "Verification status" and "Categories" panels in the reference image have no backing data today. Add them as **static, clearly non-functional placeholder UI** matching the screenshot's visual treatment — they must not claim to represent real verification/category data, and must not block or alter the real findings/panels beside them.
- Findings stay grouped per file in collapsible sections (existing `AnalysisResults` behavior) — only the visual styling (colors, pills, spacing) is restyled to match the reference; do not flatten into per-finding cards, and do not add finding IDs, search, or filter in this ticket.
- The restyle also covers the surrounding app shell (sidebar nav, top breadcrumb/status bar) to match the reference, reusing existing shell components rather than duplicating them.

### Components

Restyle existing components in place (do not create a parallel isolated page):

```text
results-page.tsx            (existing — header actions, layout restyle)
analysis-stage-layout.tsx   (existing — header/workflow restyle)
workflow-stepper.tsx        (existing — visual restyle only)
severity-chip.tsx           (existing — restyle to severity-summary-card treatment)
analysis-results.tsx        (existing — visual restyle, keep per-file grouping)
project-findings.tsx        (existing — visual restyle)
```

New, additive-only components for the placeholder panels:

```text
verification-status-panel.tsx   (new — static placeholder, matches reference)
categories-panel.tsx             (new — static placeholder, matches reference)
```

### Data Contract

No new frontend-only fixture presentation model is introduced. Severity Summary counts are derived from the real `ProjectFindings.stats.issues_by_severity` / per-file `issues` already returned by the backend (see `frontend/src/lib/api.ts`), consistent with the existing 3-tier `IssueSeverity` type. The placeholder Verification/Categories panels use local, clearly-labeled static display data only (no fixture data contract to keep in sync with future backend work).

### Header

Match the supplied Results design.

Workflow state:

```text
Input     = completed
Analysis  = completed
Results   = current
```

Header content:

```text
Authentication Service                 Analysis complete

24 findings across 3 files · completed today at 10:44 · 1m 52s

[ Export report ] [ + New analysis ]
```

Requirements:

- Reuse the existing workflow stepper (`WorkflowStepper`) rather than creating another implementation.
- Results must use `aria-current="step"` (already the case today — keep it).
- Input and Analysis render using the existing completed-state treatment.
- Show the `Analysis complete` status badge, restyled to match the reference.
- Project name/metadata continue to come from the real `AnalysisDraft`/`AnalysisResult` already passed into `ResultsPage` — do not introduce a parallel fixture object for data that already exists live.
- If project name is unavailable, keep/use a sensible fallback such as `Analysis Results`.

### Actions

#### Export report

This remains a **presentation-only control** for this ticket (the real report-export backend flow is a separate, future ticket).

The button should:

- render with the reference's design treatment
- be keyboard accessible
- expose a callable `onExport` prop
- not fabricate a downloaded report

Tests may pass a mock callback and verify invocation.

#### New analysis

Keep the existing `onNewAnalysis` callback wiring (`ResultsPage` already has this) — only restyle the button, don't change its behavior or add new routing/orchestration.

### Severity Summary

Render **three** reusable summary cards, one per real severity, styled after the reference's card treatment:

```text
error     N   Immediate remediation
warning   N   Resolve before release
info      N   Quality improvements
```

Counts come from the real `ProjectFindings.stats.issues_by_severity` (falling back to counting `result.files[].issues` when there's no project-level `ProjectFindings`), not a frontend fixture.

Each `SeveritySummaryCard` should receive data via props rather than contain hardcoded counts:

```ts
type SeveritySummaryCardProps = {
  severity: IssueSeverity; // "error" | "warning" | "info"
  count: number;
  description: string;
};
```

Severity descriptions may remain frontend-defined display copy.

### Severity Count Validation

The UI should derive the displayed total from the real counts already present (e.g. sum of `issues_by_severity`, or total issues across files). Do not silently rewrite or fabricate a `findingCount` — if a project-level total exists, display it as-is; otherwise derive it from the per-file issue counts already used elsewhere in `AnalysisResults`.

### Design Requirements

Match the reference screenshot (`docs/issues/Verify — Results Dashboard.png`):

- existing dark Verify application shell, restyled sidebar/top breadcrumb/status bar to match
- restrained violet accents
- Results workflow step highlighted
- green completion treatment where appropriate
- three evenly spaced severity summary cards on desktop (not four — see Scope Decision)
- severity indicator includes text/icon treatment in addition to color
- thin borders and existing surface tokens
- no new design-system tokens unless necessary
- static placeholder "Verification status" and "Categories" panels matching the reference's visual treatment, clearly using local non-functional display data

Do not change the existing per-file Findings grouping/collapsible behavior, search, filtering, or finding-detail navigation in this ticket — restyle visuals only.

### Responsive Behavior

This ticket should ensure the header, severity summary, and new placeholder panels do not break at narrower widths.

At minimum:

- action buttons may wrap
- metadata may wrap naturally
- severity cards can transition from 3 columns to 2 columns and then 1 column
- no page-level horizontal overflow
- workflow stepper remains understandable

Full Results-page responsive refinement can remain in the later responsive ticket.

### Accessibility

- Results step uses `aria-current="step"`.
- Completion badge includes readable text.
- Severity is not represented by color alone.
- Buttons are keyboard accessible.
- Visible focus treatment remains intact.
- Heading hierarchy is semantic.
- Severity counts remain available as text.
- Placeholder Verification/Categories panels are clearly labeled (e.g. via visible copy) as non-functional display, not implied live data.

### Acceptance Criteria

- [x] Existing live Results page (`ResultsPage`) continues to render real analysis data — nothing existing is removed.
- [x] No backend API/schema changes are made in FE-05D.
- [x] Input and Analysis display as completed workflow steps.
- [x] Results displays as the current workflow step.
- [x] Completion status is visible and accessible.
- [x] Project title/metadata continue to come from the real `AnalysisDraft`/`AnalysisResult`.
- [x] Missing project name falls back gracefully.
- [x] Three severity cards render from real `issues_by_severity`/issue counts.
- [x] Sum of severity card counts matches the displayed finding total.
- [x] Severity cards do not rely solely on color.
- [x] Export Report invokes a supplied callback but does not fake a report download.
- [x] New Analysis still invokes the existing callback.
- [x] Header actions are keyboard accessible.
- [x] Layout remains usable at narrow widths.
- [x] No analysis API, history API, or backend job-contract changes are introduced.
- [x] Verification status and Categories panels render as clearly-labeled static placeholders without breaking the real findings panels.

### Out of Scope

- Analysis job polling changes
- Results/history API migration
- Flattening Findings into per-finding cards with IDs
- Search/filter functionality
- Finding detail page
- Real verification-status data/logic
- Real category analytics data/logic
- Real report generation/download
- Backend result-model changes (including adding a 4th severity tier)

### TDD / Git Workflow

Complete one subtask at a time.

For each subtask:

1. Write the failing focused test.
2. Run it and confirm the expected failure.
3. STOP.
4. Stage only the files modified for that red phase.
5. Commit and push the red phase.
6. Implement the minimum passing code.
7. Run focused tests.
8. Run TypeScript and lint validation as appropriate.
9. STOP.
10. Stage only the relevant modified files.
11. Commit and push the green phase.
12. Continue only after the previous subtask is complete.

Do not use `git add .`.
Do not batch unrelated changes.

### Suggested Subtasks

#### Subtask 1 — Restyle ResultsPage shell and workflow header
Restyle the existing `AnalysisStageLayout`/`WorkflowStepper`/header of the real `ResultsPage` to match the reference, keeping all existing props/behavior (title, completion status, metadata, workflow state) wired to real data.

#### Subtask 2 — Restyle header actions
Restyle the existing Export Report and New Analysis controls to match the reference; keep their existing callback wiring (`onExport` new, `onNewAnalysis` existing) unchanged.

#### Subtask 3 — SeveritySummaryCard
Build and unit-test one reusable severity card styled after the reference, taking real `IssueSeverity` values.

#### Subtask 4 — SeveritySummary
Render three cards (error/warning/info) derived from the real `ProjectFindings.stats.issues_by_severity`/per-file issue counts already available on `AnalysisResult`, and verify total/count behavior against that real data.

#### Subtask 5 — Verification status & Categories placeholder panels
Add the two new static placeholder panels matching the reference, clearly labeled as non-functional display data, without altering the real Findings/Project findings panels beside them.