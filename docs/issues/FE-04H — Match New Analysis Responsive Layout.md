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

## Branch / Workflow Requirement

This issue must be implemented in small, verifiable steps.

Between each subtask that is added, commit with a clear message before starting the next subtask, then push the modified files rather than batching everything into one commit/push at the end.

Required commit pattern:

- Commit after each TDD red test is added.
- Commit after each green implementation completes.
- Commit after each visual/UI refinement or review fix.
- Commit after any issue/fix discovered during review or validation.
- Push after each commit so remote stays in sync with progress.

Example workflow:

- FE-04H subtask 1 (red): add failing tests for breakpoint stacking behavior
- Commit message: `FE-04H subtask 1 (red): add responsive layout tests for New Analysis page`
- Push
- FE-04H subtask 1 (green): implement minimal passing responsive layout changes
- Commit message: `FE-04H subtask 1 (green): stack workspace and sidebar at narrow widths`
- Push

Continue this pattern between every subtask until the ticket is complete.

This issue doc must be updated after each subtask with a checkmark (for completed acceptance criteria) or an inline comment/note (for partial progress, decisions made, or deviations) so the document reflects current completion status at all times.

## Clarifications / Decisions (pre-implementation)

- **Breakpoints:** Use default Tailwind breakpoints only, no custom values. Narrow = below `xl`; desktop split (side-by-side workspace + sidebar) = `xl` and above. If testing shows `lg` is wide enough for a non-cramped two-column layout, `lg` is acceptable instead — do not force a cramped sidebar/editor split just to hit `xl`. Medium widths (within the "narrow" stacked range or the transition zone) should reduce page padding/gaps first while preserving editor usability, per the existing "Medium" guidance above.
- **AnalysisReadyCard scope:** FE-04H does not implement FE-04F. Keep the card's current placeholder content/props (`isReady`, `isLoading`, `onAnalyze`) as-is. Only make its container responsive (stacking, sizing, alignment) — do not add `inputMethod`, `lineCount`, `fileCount`, `PrivacyNotice`, or other CTA behavior in this ticket.
- **AppShell / mobile navigation:** No AppShell/Sidebar/mobile-nav component exists yet and none will be created in this ticket. `NewAnalysisPage` becomes responsive within its own content area only (no app-shell-level or global navigation changes). The implementation should remain compatible with a future shared responsive shell (e.g. avoid page-level assumptions that would conflict with a wrapping shell later). Global mobile navigation is out of scope.
- **Responsive test coverage:** Add automated tests for responsive structure/class contracts (e.g. asserting expected Tailwind classes/DOM order at the relevant breakpoints) using the existing test stack. Do not introduce a `matchMedia` test harness unless the implementation actually calls `window.matchMedia`. Supplement with manual visual checks at representative widths.
- **Layout implementation guidance:** Prefer grid/flex with `minmax(0, 1fr)` for the two-column split. Add `min-w-0` to the input workspace and any parent wrapping the editor to prevent flex/grid overflow. Right rail width on desktop stays ~352px (matches current `new-analysis-layout.tsx`). Narrow order remains Page Header → Input Workspace → Project Context → Ready/CTA, with the right rail becoming full-width when stacked. No page-level horizontal overflow; the code editor continues to own its own internal horizontal scrolling.
