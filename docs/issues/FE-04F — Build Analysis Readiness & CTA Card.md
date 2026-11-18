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

- [x] Correct ready label appears for each input method.
- [x] Snippet line count updates with editor content.
- [x] File count updates from Developer 1's component.
- [x] CTA remains disabled when selected input is invalid.
- [x] CTA becomes enabled when input is valid.
- [x] Button uses the strong violet treatment in the design.
- [x] Loading state prevents duplicate submission.
- [x] Privacy message appears under CTA.
- [x] Ready/error state is not communicated solely by color.

## Revisit — Snippet Mode Container Wiring Bug

**Symptom:** with the "Paste code" tab active, the sidebar card kept showing
upload-mode copy ("Ready to analyze" + file count) instead of "Snippet
ready" + line count.

**File/container identified:**

- `frontend/src/components/new-analysis/analysis-ready-card.tsx` —
  `AnalysisReadyCard`/`AnalysisReadyStatus` already branch correctly on
  `inputMethod`, but every prop (`inputMethod`, `lineCount`, `fileCount`,
  `isSubmitting`) defaults when not supplied (`inputMethod = "upload"`).
- `frontend/src/components/new-analysis/analysis-sidebar.tsx` —
  `AnalysisSidebar` is the container between the page and the card; it
  spreads `...readyCardProps` straight into `AnalysisReadyCard` with no
  defaults of its own, so it silently drops whatever the page doesn't pass.
- `frontend/src/components/new-analysis/new-analysis-page.tsx` — owns
  `inputMethod`, `snippet`/`lineCount`, `files.length`, and `isSubmitting`,
  and is responsible for threading all four into `<AnalysisSidebar>`.

**Root cause:** a merge conflict between `feature/FE-04F` and
`feature/full_stack` in `new-analysis-page.tsx`. The `feature/FE-04F` side
of the `<AnalysisSidebar>` call passed `inputMethod`, `lineCount`,
`fileCount`, and `isSubmitting`; the `feature/full_stack` side (which had
since added `projectContext`/`documentIds` wiring) only passed `isReady`
and `onAnalyze` plus the new context props. Taking the conflicting block
as-is would have kept the `full_stack` side and lost the four readiness
props, so `AnalysisReadyCard` would fall back to its `inputMethod =
"upload"` default on every render regardless of the active tab.

**Fix:** resolve the conflict by passing all props together —
`inputMethod`, `isReady`, `lineCount`, `fileCount`, `isSubmitting`,
`onAnalyze` *and* `projectContext`, `onProjectContextChange`,
`documentIds`, `onDocumentIdsChange` — from `new-analysis-page.tsx` into
`<AnalysisSidebar>`. No changes needed in `analysis-ready-card.tsx` or
`analysis-sidebar.tsx` themselves; this was purely a dropped-prop wiring
issue at the page level. Covered by the existing `analysis-ready-card.test.tsx`
and `new-analysis-page.analyze.test.tsx` snippet-mode assertions.

## Revisit — Updated Design: Awaiting-Input State & Dynamic Estimate

Reference: `Code Review` screenshot (file mode, 3 files selected, ready
state) — see attached PNG. The card itself (header icon, label, detail
line, CTA, privacy row) matches this mock, but the component is currently
missing an explicit **not-ready** visual state and uses a hardcoded time
estimate. Updated requirements below supersede the original "Readiness
Rules" and "Design" sections where they conflict.

### Not-ready ("awaiting input") state

- `AnalysisReadyStatus` currently only renders the icon slot when
  `isReady` is true, and shows mode-specific not-ready copy ("Add files to
  begin" / "Paste code to begin"). Replace with a single, mode-agnostic
  not-ready state:
  - **Icon:** keep the icon slot present in both states so the layout
    never shifts. Not ready → a neutral outline icon (`Circle`, or
    another simple muted status icon), same icon regardless of
    `inputMethod` — do **not** use different file/code icons per mode,
    since this state is intentionally mode-agnostic. Ready → the
    existing success-styled `CheckCircle2`. The success check must never
    render unless `isReady` is true.
  - **Label:** `"Awaiting input"` when not ready, regardless of
    `inputMethod` (replaces the current `"Add files to begin"` /
    `"Paste code to begin"` copy).

### Unified file-count detail line

- Replace the snippet-mode "N lines" detail with a **file count** in both
  modes, so the detail line always reads `"{n} file(s) · {estimate}"`:
  - File upload mode: `n = fileCount` (as today).
  - Paste code mode: `n = 1` only once the snippet is actually
    ready/valid — reuse the same snippet readiness source of truth
    already used to enable the Analyze Code CTA (`isSnippetValid` /
    `validateCodeInput`), not merely "contains non-whitespace text".
  - No input, or a present-but-not-yet-valid snippet: `n = 0` (shown
    alongside the "Awaiting input" label, e.g. `"0 files"`). This keeps
    the detail line consistent with the readiness state — never show
    `"1 file"` while the card still says "Awaiting input".
- `lineCount` is no longer used for display; `AnalysisReadyCardProps` and
  `AnalysisReadyStatusProps` can drop it in favor of always deriving the
  file count at the page level (`inputMethod === "upload" ? fileCount :
  isSnippetValid ? 1 : 0`).

### Dynamic time estimate (backend-driven)

- The `"estimated 1–2 min"` / `"estimated under 1 min"` strings are
  currently static in the frontend. The goal of this revisit is
  specifically to remove these fabricated static estimates.
- **Source:** a backend **heuristic formula**, not a preliminary
  LLM/model call and not historical-duration prediction. No historical
  duration dataset exists yet, and a model call just to estimate latency
  would itself add latency/cost. The heuristic should be deterministic,
  cheap, testable, and structured so it can be swapped for
  historical-duration modeling later without changing the frontend
  contract (i.e. same request/response shape).
- **Endpoint:** a dedicated, lightweight pre-submission endpoint —
  `POST /review/estimate` — not an addition to the normal review
  response (that only arrives after the analysis has already completed).
  It must stay a quick lookup/calculation, not a mini-analysis endpoint:
  it only inspects size, count, language, and selected-document workload,
  and must not run any real parsing/analysis/LLM work.
- **Inputs:** more than just file count —
  - File mode: total input size/bytes, file count, and language/file
    types.
  - Snippet mode: snippet size/LOC and selected language.
  - Selected reference/project documents (`documentIds`), since they
    materially participate in the analysis pipeline and add processing
    work.
  - Explicitly excluded: project name or other metadata that doesn't
    affect computation.
- **Client behavior:** debounce requests as input changes and ignore
  stale responses (e.g. tag requests and drop any response that isn't
  for the latest input).
- **Loading/error/empty states:**
  - While requesting: show neutral copy, e.g. `"Estimating…"`.
  - On failure/unavailable: omit the estimate (or show a neutral
    unavailable state) — do **not** fall back to the old hardcoded
    `"1–2 min"` / `"under 1 min"` strings.
  - No input: show only the file count (`"0 files"`), with no estimate
    segment at all.

### Privacy row (confirmed, no change)

- Keep the existing row under the CTA exactly as implemented: lock icon +
  `"Encrypted in transit. Never used to train models."` via
  `PrivacyNotice`. Already matches the mock.

### Updated Acceptance Criteria

- [x] Not-ready state shows the same muted, mode-agnostic outline icon
      (never the success check mark) alongside `"Awaiting input"`, for
      both input methods, with no layout shift between states.
- [x] Ready state still shows the success check icon and mode-appropriate
      ready label (`"Ready to analyze"` / `"Snippet ready"`).
- [x] Detail line always reads as a file count: real file count in upload
      mode, `1` only once the snippet is ready/valid (same source of
      truth as the CTA), `0` otherwise/when there is no input.
- [x] `POST /review/estimate` returns a heuristic-based estimate from
      size/count/language/selected-document inputs only, with no
      parsing/analysis/LLM work in the hot path.
- [x] Frontend debounces estimate requests as input changes and ignores
      stale responses.
- [x] Detail line shows `"Estimating…"` while the request is in flight,
      and omits the estimate (no fallback to the old static strings) on
      failure/unavailability or when there is no input.
- [x] Privacy row (lock icon + "Encrypted in transit. Never used to train
      models.") remains under the CTA unchanged.
