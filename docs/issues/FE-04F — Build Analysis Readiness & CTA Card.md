# FE-04F — Build Analysis Readiness & CTA Card

**Assignee:** Developer 2
**Priority:** High
**Estimate:** 2 points

## User Story

As a Verify user, I want clear feedback about whether my selected input is ready so that I know when I can begin an analysis.

## Components to Create

```text
AnalysisReadyCard
AnalysisReadyStatus
AnalyzeCodeButton
PrivacyNotice
```

## Design

This is the small card underneath Project Context.

### File mode

```text
✓  Ready to analyze
   3 files · estimated 1–2 min

[              Analyze Code →              ]

🔒 Encrypted in transit. Never used to train models.
```

### Snippet mode

```text
✓  Snippet ready
   16 lines · estimated under 1 min

[              Analyze Code →              ]

🔒 Encrypted in transit. Never used to train models.
```

The original design explicitly changes the readiness content according to input mode.

## Component Contract

```ts
type AnalysisReadyCardProps = {
  inputMethod: AnalysisInputMethod;
  isReady: boolean;
  lineCount?: number;
  fileCount?: number;
  isSubmitting: boolean;
  onAnalyze(): void;
};
```

Developer 1 can expose file readiness/count.

Your `CodeSnippetInput` can expose code state required to derive snippet readiness/count.

## Readiness Rules

### Snippet

Ready when:

```ts
code.trim().length > 0
```

Use existing FE-02 validation as the source of truth where possible.

### Files

Ready when Developer 1 reports at least one accepted file.

## CTA Behavior

Button states:

```text
Disabled
Ready
Submitting
```

During submission:

```text
Starting analysis…
```

- Disable duplicate clicks.
- Do not modify the code or selected files.
- Do not use formatting state as submission state.

## State Separation

```text
isFormatting   // CodeSnippetInput only
loading        // CodeSnippetInput state
isSubmitting   // New Analysis page / CTA only
```

These must remain distinct.

## Acceptance Criteria

- [ ] Correct ready label appears for each input method.
- [ ] Snippet line count updates with editor content.
- [ ] File count updates from Developer 1's component.
- [ ] CTA remains disabled when selected input is invalid.
- [ ] CTA becomes enabled when input is valid.
- [ ] Button uses the strong violet treatment in the design.
- [ ] Loading state prevents duplicate submission.
- [ ] Privacy message appears under CTA.
- [ ] Ready/error state is not communicated solely by color.
