# FE-04D — Build Project Context Sidebar Card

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

- [ ] Three fields match approved design.
- [ ] All fields are optional.
- [ ] Values propagate to page-level state.
- [ ] Values survive input-method changes.
- [ ] User can submit without completing any field.
- [ ] All fields have visible labels.
- [ ] Framework dropdown supports keyboard interaction.
- [ ] Long values do not overflow the card.
