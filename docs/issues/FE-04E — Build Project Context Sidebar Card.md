# FE-04E — Build Project Context Sidebar Card

**Assignee:** Developer 2
**Priority:** Medium
**Estimate:** 2 points

## User Story

As a Verify user, I want to optionally provide project context so that Verify can prioritize relevant standards and risks.

## Components to Create

```text
ProjectContextCard
ProjectNameField
PrimaryGoalField
FrameworkSelector
```

## Design

The card appears in **exactly the same location in both screenshots**, confirming that project context belongs to the page rather than either input mode.

Header:

```text
Project context                         OPTIONAL

A little context helps Verify prioritize relevant
standards and risks.
```

Fields:

```text
Project name
[ Authentication Service ]

Used to organize this analysis.

Primary goal
[ Security and release readiness ]

Framework
[ Node.js / Express                  v ]
```

## Data Model

```ts
export type ProjectContext = {
  projectName: string;
  primaryGoal: string;
  framework: string;
};
```

All values remain optional for submission.

## Layout Requirements

- Right sidebar card.
- Rounded panel matching other Verify surfaces.
- Approximately `20px` inner padding.
- Field groups stacked vertically.
- Approximately `16–20px` between fields.
- Labels use muted/light text.
- `OPTIONAL` appears in small muted uppercase text at upper right.
- Project-name helper text is shown below the field.
- Framework uses a dropdown.

## Ownership

`NewAnalysisPage` should own this state.

Do **not** put project context inside:

```text
CodeSnippetInput
FileUploadPanel
```

## Acceptance Criteria

- [x] Three fields match approved design.
- [x] All fields are optional.
- [x] Values propagate to page-level state.
- [x] Values survive input-method changes.
- [x] User can submit without completing any field.
- [x] All fields have visible labels.
- [x] Framework dropdown supports keyboard interaction.
- [x] Long values do not overflow the card.

## Implementation Notes

- Added `ProjectContextCard`, `ProjectNameField`, `PrimaryGoalField`, and `FrameworkSelector` under `frontend/src/components/new-analysis/`.
- Added the shared `ProjectContext` type and `EMPTY_PROJECT_CONTEXT` in `frontend/src/lib/project-context.ts`.
- Kept project-context state owned by `NewAnalysisPage` and passed it through `AnalysisSidebar`, so it remains page-level rather than living inside either input mode.
- Preserved the approved card copy and helper text, and used a native `<select>` for framework so keyboard interaction comes from the browser's built-in select behavior.
- Kept all fields optional by initializing them to empty strings and leaving analysis readiness/submission tied only to file upload or snippet validity.
- Added tests covering visible labels, empty initial values, field-to-parent change propagation, persistence across input-method switches, and protection against remounting/resetting the code snippet editor while project context is edited.
- Applied the follow-up visual polish requested during implementation: the framework placeholder uses muted styling, and the Project name, Primary goal, and Framework controls now use the purple brand focus ring.
