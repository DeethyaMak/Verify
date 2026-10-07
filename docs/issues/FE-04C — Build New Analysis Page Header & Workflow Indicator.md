# FE-04C — Build New Analysis Page Header & Workflow Indicator

**Assignee:** Developer 2
**Priority:** Medium
**Estimate:** 1–2 points

## User Story

As a Verify user, I want the page to explain what I am analyzing and where I am in the workflow so that the analysis process is easy to understand.

## Components to Create

```text
AnalysisPageHeader
WorkflowStepper
WorkflowStep
PrivacyBadge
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

```ts
type AnalysisInputMethod = "files" | "snippet";

type AnalysisPageHeaderProps = {
  inputMethod: AnalysisInputMethod;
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
