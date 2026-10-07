# FE-04C — Build New Analysis Page Header & Workflow Indicator

**Assignee:** Developer 2
**Priority:** Medium
**Estimate:** 1–2 points

## User Story

As a Verify user, I want the page to explain what I am analyzing and where I am in the workflow so that the analysis process is easy to understand.

## Clarifications (resolved before implementation)

1. Use the existing shared `AnalysisInputMethod` (`"upload" | "snippet"`) from `input-method-tabs.tsx`. Do not rename it to `"files"`.
2. Do not recreate `AnalysisPageHeader`. Extend the existing FE-04A component (title/subtitle-by-mode is already implemented) only where needed — add `PrivacyBadge` to it.
3. Follow the page structure defined in `.github/skills/SKILL.md`:

   ```text
   PageContainer
   ├── FlowContext
   │   ├── AI-assisted audit eyebrow
   │   └── WorkflowStepper
   └── AnalysisPageHeader
       ├── mode-specific title
       ├── mode-specific subtitle
       └── PrivacyBadge
   ```

4. `WorkflowStepper` is a reusable component with `currentStep: "input" | "analysis" | "results"`, so future Analysis/Results pages can reuse it with a different active step.
5. Only `current` and `inactive` visual states are needed now. Structure the implementation (e.g. a status-keyed style map) so a `completed` state can be added later without a rewrite — do not design `completed` styling yet.
6. The current step must use `aria-current="step"`, a filled/accented circle, and stronger text — so state is never communicated by color alone.
7. Connector lines between steps remain static/dashed for this ticket (no progress-based styling yet).
8. `WorkflowStep` is exported as its own reusable subcomponent of `WorkflowStepper`.
9. Use the Lucide `Sparkles` icon for the "AI-assisted code audit" eyebrow.
10. Keep the existing mode-specific header copy already implemented in `AnalysisPageHeader` (FE-04A) unchanged.

## Components to Create

```text
FlowContext        (new)
WorkflowStepper     (new)
WorkflowStep        (new, exported subcomponent of WorkflowStepper)
PrivacyBadge        (new)
AnalysisPageHeader  (existing, FE-04A — extend with PrivacyBadge only)
```

## Design Requirements

The screenshots show three distinct horizontal areas within the page header.

### Top row

Left:

```text
AI-ASSISTED CODE AUDIT
```

Right:

```text
1 Input ─── 2 Analysis ─── 3 Results
```

### Main heading area

The content changes based on the input method.

**File mode**

```text
Start a new analysis

Upload source files or paste a focused snippet.
Verify will map risks, quality signals, and standards
without changing your code.
```

**Snippet mode**

```text
Analyze a code snippet

Paste a focused function or module for a fast,
context-aware audit before you commit.
```

### Privacy badge

Right side beneath the workflow stepper:

```text
● Private by default
```

## Workflow Behavior

For this page:

```text
Input     = current
Analysis  = inactive
Results   = inactive
```

The current step should use the violet accent treatment seen in the design.

The inactive steps should use muted text and outlined number indicators.

## Mode Contract

Reuse the existing shared type from `input-method-tabs.tsx` — do not redefine or rename it:

```ts
// already defined in @/components/new-analysis/input-method-tabs
type AnalysisInputMethod = "upload" | "snippet";

type AnalysisPageHeaderProps = {
  inputMethod?: AnalysisInputMethod; // already implemented in FE-04A
};

type WorkflowStepId = "input" | "analysis" | "results";

type WorkflowStepperProps = {
  currentStep: WorkflowStepId;
};
```

## Acceptance Criteria

- [ ] Correct heading appears for File Upload mode.
- [ ] Correct heading appears for Paste Code mode.
- [ ] Description changes with the mode.
- [ ] `Input` is visually and semantically current.
- [ ] `Analysis` and `Results` remain visible but inactive.
- [ ] Privacy badge appears at the right side of the heading area.
- [ ] Current step is not indicated by color alone.
- [ ] Heading structure uses semantic HTML.
- [ ] Changing modes updates copy without remounting unrelated page content.

## Branch / Workflow Requirement

This issue must be implemented in small, verifiable steps, consistent with FE-04A.

**Before starting the next subtask, the current subtask's work must be staged, committed, and described in the commit message.** This applies to every subtask below — tests (red) and implementation (green) are each their own commit.

Required commit pattern:

- Commit after each TDD red test is added.
- Commit after each green implementation completes.
- Commit after each visual/UI refinement or review fix.

## Suggested Subtasks

### Subtask 1: `WorkflowStep` + `WorkflowStepper`

- Add failing tests for step rendering, `currentStep`-driven status, and `aria-current="step"` on the current step.
- Implement `WorkflowStep` (exported subcomponent) and `WorkflowStepper`, with a status-keyed style map structured for a future `completed` state.
- Commit red, then commit green.

### Subtask 2: `FlowContext`

- Add failing tests for the eyebrow label (with `Sparkles` icon) and `WorkflowStepper` placement within `FlowContext`.
- Implement `FlowContext` composing the eyebrow and `WorkflowStepper`.
- Commit red, then commit green.

### Subtask 3: `PrivacyBadge` + `AnalysisPageHeader` extension

- Add failing tests for `PrivacyBadge` content/placement and its presence within the existing `AnalysisPageHeader`.
- Implement `PrivacyBadge` and extend `AnalysisPageHeader` (FE-04A) to render it, without altering existing title/subtitle behavior.
- Commit red, then commit green.

### Subtask 4: Wire `FlowContext` into `NewAnalysisPage`

- Update/add failing tests asserting `FlowContext` renders above `AnalysisPageHeader` on `NewAnalysisPage`, with `currentStep="input"`.
- Wire `FlowContext` into the page composition.
- Commit red, then commit green.

### Subtask 5: Final validation

- Run the full frontend test suite.
- Check acceptance criteria against the implementation.
- Commit any final fixes.

## Implementation Progress

- [ ] Subtask 1: `WorkflowStep` + `WorkflowStepper` (red/green committed)
- [ ] Subtask 2: `FlowContext` (red/green committed)
- [ ] Subtask 3: `PrivacyBadge` + `AnalysisPageHeader` extension (red/green committed)
- [ ] Subtask 4: Wire `FlowContext` into `NewAnalysisPage` (red/green committed)
- [ ] Subtask 5: Final validation committed
