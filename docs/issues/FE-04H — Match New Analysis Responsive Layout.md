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

- [x] Layout works at desktop width shown in designs. *(Unchanged side-by-side columns/widths at `xl` and above; existing FE-04A desktop tests still pass.)*
- [x] Columns stack appropriately at narrow widths. *(`NewAnalysisLayout` stacks below `xl`, sidebar becomes full width; see `new-analysis-layout.test.tsx`.)*
- [x] Input appears before optional project context. *(Unchanged DOM order: workspace column renders before sidebar column.)*
- [x] Editor remains usable. *(No changes to `CodeSnippetInput`/Monaco; `min-w-0` chain preserved through the workspace column.)*
- [x] No card overlaps another. *(Stacking uses normal flow with `gap-6`, no absolute positioning introduced.)*
- [x] No unintended page-level horizontal overflow. *(`overflow-x-hidden` added to the page root in addition to the existing layout-level guard; `min-w-0` preserved on all flex children.)*
- [x] Long filenames remain contained within `CodeSnippetInput`. *(Already handled pre-existing via `truncate` + `title` in `FileNameDisplay`; unchanged by this ticket.)*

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

## Implementation Notes (post-implementation)

- **Breakpoint used:** `xl` (1280px, default Tailwind) is the Desktop/Narrow split for `NewAnalysisLayout` — columns stack (`flex-col`) below `xl` and sit side by side (`xl:flex-row`) at `xl` and above; the sidebar column is `w-full` below `xl` and `w-[352px]` at `xl`+. `lg` was not needed — at 1280px+ the existing fixed desktop measurements (≈738px editor / 352px sidebar) continue to fit comfortably inside `max-w-[1200px]`, so there was no reason to drop to the cramped `lg` alternative the ticket allowed as a fallback.
- **Page root padding:** `NewAnalysisPage`'s root now uses `px-4 py-6` by default and restores `sm:px-6 sm:py-8` at the `sm` breakpoint (640px), plus `overflow-x-hidden` as a page-level guard in addition to the existing guard on `NewAnalysisLayout`.
- **Workflow indicator compacting:** `FlowContext` now wraps (`flex-wrap`) instead of overflowing, and `WorkflowStep` labels are visually hidden below `sm` (`sr-only sm:not-sr-only`) while numbered badges and `aria-current`/"(completed)" text remain always present, so the indicator stays understandable (including to assistive tech) at every width.
- **Page header:** `AnalysisPageHeader` stacks title/subtitle above the `PrivacyBadge` below `sm`, and returns to the original side-by-side row at `sm` and above.
- **AnalysisReadyCard / ProjectContextCard:** no changes made to either component file — both were already width-agnostic (no fixed widths), so making their shared container (`NewAnalysisLayout`'s sidebar column) responsive was sufficient, per the FE-04F scope decision above.
- **AppShell/mobile nav:** not created, per the decision above; `NewAnalysisPage` is responsive only within its own content area.
- **Testing:** added class-contract tests (`toHaveClass` assertions on the relevant Tailwind responsive utilities) across `new-analysis-layout.test.tsx`, `new-analysis-page.responsive.test.tsx` (new), `flow-context.test.tsx`, `workflow-step.test.tsx`, and `analysis-page-header.test.tsx`, per the "no `matchMedia` harness unless actually used" decision. Full suite: 46 test suites / 306 tests passing. Manual check was limited to a dev-server smoke load (no resizable-viewport screenshot tool was available in this environment) — a human visual pass at representative widths is still recommended before merge.

## Review Fix: InputMethodTabs overflow

Discovered during manual review (squishing the page very small): the "Paste code" tab visually overspilled the input workspace's rounded tablist container.

- **Root cause (pre-existing, not introduced by this ticket):** both tab buttons in `InputMethodTabs` were `flex-1` with no `min-w-0`, so each button's intrinsic content (icon + label text) set a minimum width that could exceed its fair share of the tablist's width, overflowing the container at very narrow widths instead of shrinking.
- **Fix:** added `min-w-0` to each tab button so it can shrink below its content width, and the label text is now hidden below `sm` (kept available to assistive tech via `sr-only sm:not-sr-only`, matching the `WorkflowStep` compacting pattern), leaving an icon-only tab at narrow widths. `shrink-0` was added to each tab's icon so the icon itself is never the thing that gets squeezed.
- **Tests:** added a class-contract test in `input-method-tabs.test.tsx` asserting `min-w-0` on both tabs and `sr-only`/`sm:not-sr-only` on both labels (red confirmed, then green). Full suite re-run after the fix: 46 test suites / 307 tests passing.

### Follow-up: label still overflowed at widths just above `sm`

After the fix above, manual testing showed the "Paste code" label could still overspill the container once it became visible (widths at/above `sm`, before there's enough room for the full text).

- **Root cause:** `sm:truncate` was applied to the label `<span>`, but the span itself (a flex item of the button) had no `min-w-0`. Flex items default to `min-width: auto`, and `truncate` sets `white-space: nowrap`, so the span's intrinsic minimum width was still its *untruncated* text width — truncation never actually engaged, and the span kept forcing the button wider than its container.
- **Fix:** added `min-w-0` to the label span alongside the existing `sr-only sm:not-sr-only sm:truncate`, so it can actually be clipped once it becomes visible.
- **Tests:** added a class-contract test asserting `min-w-0` on both labels (red confirmed, then green). Full suite re-run: 46 test suites / 308 tests passing.
- Commits: red `03e510b`, green `50c3eee`.

### Follow-up #2: stack tabs vertically below `sm` instead of hiding the label

Manual testing showed the label could still overspill the container at widths just above `sm`, even with truncation wired up correctly. Shrinking/hiding the label text was treated as a workaround rather than a real fix, and the user asked for a layout change instead: stack the two tabs on top of each other rather than side by side once the window gets very narrow.

- **Fix:** the tablist (`role="tablist"`) now renders `flex-col` by default and switches to `sm:flex-row` at `sm` and up. Below `sm` each tab is full width (stacked), so there's always enough room for its label — the label no longer needs to be hidden (`sr-only`/`sm:not-sr-only` removed) and is now always visible, with `min-w-0 truncate` kept as a safeguard rather than the primary mechanism. `min-w-0` remains on each button for the row layout at `sm`+.
- **Tests:** replaced the icon-only-below-`sm` assertions with class-contract tests asserting `flex-col`/`sm:flex-row` on the tablist and that labels are never `sr-only` (red confirmed, then green). Full suite re-run: 46 test suites / 309 tests passing.
- Commits: red `63f8f9d`, green `34bab1f`.

## Local PR Review (pre-merge)

A local PR review (security/performance/quality) was run against the FE-04H-scoped diff before merge. Overall: **APPROVED_WITH_SUGGESTIONS** — no security or performance findings (pure presentational Tailwind/JSX changes, no auth/DB/API/loop code touched). Quality findings, both addressed below:

1. **`WorkflowStep` hid its label below `sm`** using the same `sr-only sm:not-sr-only` pattern that had already been tried and rejected for `InputMethodTabs` as worse UX — inconsistent with that decision and arguably not "understandable" per the ticket's own requirement. → Resolved in Review Fix 1 below.
2. **`overflow-x-hidden`** (page root + layout) risked clipping focus rings/shadows/dropdowns that bleed past the container edge, rather than being a true fix for the underlying overflow. → Addressed via the manual validation pass in Review Fix 2 below.
3. (Process note, no code change) Three rounds of the same `InputMethodTabs` overflow bug passed class-contract tests at every broken intermediate state — confirms jsdom `toHaveClass` assertions can't prove real browser layout/flex-shrink behavior. Logged as a testing-limitation note (see Review Fix 2) and recommended as a separate future QA ticket for Playwright/visual regression coverage — not part of this ticket's scope.

## Review Fix 1: WorkflowStep labels must stay visible (not hidden below `sm`)

- **Issue:** `WorkflowStep` visually hid its label below `sm` (`sr-only sm:not-sr-only`), leaving only a bare numbered circle at narrow widths. The ticket requires the workflow indicator to "remain understandable" at every width, and this was the same hide-the-label approach already rejected for `InputMethodTabs` (Follow-up #2) in favor of a layout change.
- **Fix:** `WorkflowStep`'s label is now always visible (removed `sr-only sm:not-sr-only`). Overflow at narrow widths is instead handled by letting `WorkflowStepper`'s `<ol>` wrap (`flex-wrap` added) — consistent with the wrap/stack approach already used by `FlowContext` and `InputMethodTabs`, rather than hiding content.
- **Tests:** updated `workflow-step.test.tsx` to assert the label is never `sr-only`; added a test to `workflow-stepper.test.tsx` asserting `flex-wrap` on the stepper (red confirmed, then green). Full suite re-run: 46 test suites / 310 tests passing.
- Commits: red `fbc6a18`, green `0c765ef`.

## Review Fix 2: manual responsive validation

Checklist (per local PR review follow-up): focus rings on tabs/buttons/selects/editor controls, the language dropdown near the page edge, the workflow stepper, long filenames, long code lines, the Project Context card, the Ready/CTA card, 200% zoom, and widths around 375 / 768 / 1024 / 1280+.

- **Code-level audit performed** for every item above (file-by-file, not just class-contract tests):
  - `CodeEditor` scrolls long lines horizontally within its own bounded element (`overflow: auto`) — no page-level overflow.
  - `ProjectContextCard`, `AnalysisReadyCard`, and all nested fields are width-agnostic (`w-full`/`min-w-0`, no fixed pixel widths) — safe inside the sidebar column at both `w-[352px]` (desktop) and `w-full` (stacked).
  - `FileNameDisplay` truncates with `truncate` and exposes the full name via `title`.
  - Every `overflow-hidden`/`overflow-x-hidden` in `frontend/src/components` was enumerated: none wrap an absolutely-positioned popover, and the one dropdown in this flow (`LanguageSelector`) is a native `<select>`, which browsers render outside the normal document flow/clipping — not affected by an ancestor's `overflow-hidden`. Focus-visible rings on controls near `overflow-hidden` containers (e.g. the code input card) sit well inside existing padding, so clipping is not expected.
  - Only two breakpoints are used across `new-analysis/` (`sm` = 640, `xl` = 1280) with nothing at `md`/`lg` — no inconsistent "cliff" between 640–1280px, so 375/768/1024/1280+ should all render one of the two already-covered layouts.
- **Limitation:** this environment has no resizable-viewport browser/screenshot tool, so the above is a thorough static-code audit, not a pixel-verified visual pass. **A human visual check in an actual browser at the listed widths/zoom is still required before merge** — this was not downgraded to optional.
- **Testing-limitation note (for future QA):** this ticket needed three rounds of fixes on `InputMethodTabs` where jsdom class-contract tests (`toHaveClass`) passed at every broken intermediate state, because asserting a Tailwind class string is present doesn't prove the browser's actual flex/box-model layout resolves as intended. Recommend a follow-up QA ticket to add Playwright (or similar) visual/layout regression coverage for responsive components — out of scope for FE-04H itself.
- No code changes were made in this step (audit found no issues); full suite still green: 46 test suites / 310 tests passing.
