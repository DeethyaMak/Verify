# FE-05B — Build Analysis Stage Progress Experience

## Issue metadata
- Type: Story
- Priority: High
- GitHub: #77
- Estimate: 3 points
- Status: Not started

## User Story

As a Verify user watching an analysis run, I want to see which stages have finished, which is running, and which are still queued so that I understand exactly where the review currently stands instead of a single indeterminate spinner.

## Relationship to FE-05A

FE-05A's Scope Decision 1 explicitly deferred real stage-by-stage progress because the backend review pipeline (`backend/app/pipeline.py`) runs synchronously with no stage/progress events surfaced to callers, and left `AnalysisProgressLayout` extensible for a future progress card. FE-05B builds that future card as **presentational components driven entirely by a supplied progress model** (props in, nothing fetched) — it does not add a backend streaming/progress endpoint and does not replace `AnalysisProgressLayout`'s existing indeterminate state in `AnalysisPage`. Wiring these components to a real backend progress feed is out of scope and would be a separate, explicitly-scoped ticket.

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

`4 of 6 stages underway` counts stages whose status is not `pending` (i.e. `completed` + `running` + `queued`). Percentage is computed from the supplied stages, not hardcoded — each stage contributes full weight when `completed`, half weight when `running`, and no weight when `queued`/`pending`.

## Subtasks

1. Test stage-state rendering.
2. Build reusable `AnalysisStageRow`.
3. Build stage list.
4. Build percentage/progress bar.
5. Connect component to analysis status model.

## Acceptance Criteria

- [ ] All six stages render in defined order.
- [ ] Completed, running, queued, and pending states are visually distinct.
- [ ] State is not communicated only by color.
- [ ] Completed stages may show duration.
- [ ] Running stage clearly indicates active work.
- [ ] Overall percentage updates from supplied progress state.
- [ ] Progress bar exposes accessible progress semantics.
- [ ] Unknown/missing durations do not break layout.
- [ ] Long stage descriptions remain contained.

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

- [ ] Subtask 1 — Test stage-state rendering
- [ ] Subtask 2 — Build reusable `AnalysisStageRow`
- [ ] Subtask 3 — Build stage list
- [ ] Subtask 4 — Build percentage/progress bar
- [ ] Subtask 5 — Connect component to analysis status model
