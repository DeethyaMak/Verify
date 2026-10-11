# FE-04H — Match New Analysis Responsive Layout

**Assignee:** Developer 2
**Priority:** Medium
**Estimate:** 1–2 points

## User Story

As a Verify user, I want the New Analysis dashboard to remain understandable at different screen sizes.

## Desktop Reference

The screenshots establish the desktop layout:

```text
┌─────────────────────────────────────────────────────┐
│ Page heading                          Workflow       │
│ Description                       Privacy badge     │
│                                                     │
│ ┌──────────────────────┐ ┌───────────────────────┐ │
│ │                      │ │ Project Context       │ │
│ │   Input Workspace    │ │                       │ │
│ │                      │ └───────────────────────┘ │
│ │                      │ ┌───────────────────────┐ │
│ │                      │ │ Ready / CTA           │ │
│ └──────────────────────┘ └───────────────────────┘ │
└─────────────────────────────────────────────────────┘
```

## Responsive Behavior

### Desktop

Use side-by-side workspace + sidebar.

### Medium

- Reduce outer margins first.
- Keep right rail intact while sufficient width exists.
- Protect usable editor width.

### Narrow

Stack:

```text
Page Header

Input Workspace

Project Context

Ready / CTA
```

Input remains first in DOM/read order.

## Requirements

- Preserve useful code-editor height.
- Code editor handles its own horizontal scrolling.
- Page should not horizontally scroll because of code.
- Right rail becomes full-width when stacked.
- Workflow indicator may compact but must remain understandable.
- Sidebar/app shell should use the shared mobile behavior instead of implementing a new one.

## Acceptance Criteria

- [ ] Layout works at desktop width shown in designs.
- [ ] Columns stack appropriately at narrow widths.
- [ ] Input appears before optional project context.
- [ ] Editor remains usable.
- [ ] No card overlaps another.
- [ ] No unintended page-level horizontal overflow.
- [ ] Long filenames remain contained within `CodeSnippetInput`.
