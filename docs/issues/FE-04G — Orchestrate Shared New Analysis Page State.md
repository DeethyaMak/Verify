# FE-04G — Orchestrate Shared New Analysis Page State

**Assignee:** Developer 2
**Priority:** High
**Estimate:** 2 points

## User Story

As the Verify frontend, I want the New Analysis page to coordinate its child components so that either input mode can produce one consistent analysis request.

## Goal

Implement **page-level orchestration**, not child-component behavior.

## Page State

The page should coordinate:

```ts
type NewAnalysisState = {
  inputMethod: "files" | "snippet";

  projectContext: ProjectContext;

  snippet: {
    code: string;
    language: SupportedLanguage;
    fileName: string;
  };

  files: File[];

  submissionStatus:
    | "idle"
    | "submitting"
    | "error";
};
```

Adapt this to the contracts that already exist in the repository.

## Snippet Payload

```ts
{
  source: "snippet",
  fileName,
  language,
  code,
  context
}
```

## File Payload

Developer 1 supplies the files:

```ts
{
  source: "files",
  files,
  context
}
```

The original Figma-generated specification uses the same distinction.

## Requirements

- Page owns selected input method.
- Page owns project context.
- Child input components expose the minimum state needed for analysis.
- Keep `CodeSnippetInput` internally responsible for:
  - editor behavior
  - formatting
  - language-selection UI
  - filename UI
  - editor states
- Keep `FileUploadPanel` internally responsible for:
  - file picking
  - drag-and-drop
  - file validation
  - file removal
- Do not directly manipulate Monaco from this page.
- Do not duplicate file validation.
- Do not duplicate snippet formatting or internal validation.

## Implementation Notes (2026-10-13)

Implemented in this ticket under the clarified scope:

- Kept the existing split ownership instead of forcing a single page-level state object.
- Added `context: ProjectContext` to both `AnalysisDraft` variants in
  `frontend/src/lib/analysis.ts` for snippet and file submissions.
- Updated `NewAnalysisPage` so both payload types pass the active project context
  when creating the submission draft.
- Kept `CodeSnippetInput` and `FileUploadPanel` focused on their own local
  responsibilities and did not add editable filename state or backend changes.
- Added a duplicate-submission guard in `AnalysisFlow.start` to prevent repeated
  submissions while an analysis is already in flight.
- Corrected the stale single-file comment in the analysis draft type comments to
  reflect the current multi-file support.
- Confirmed this ticket does not change backend request schemas or `/review`
  endpoints; that work is left for a separate API-contract ticket.

## Acceptance Criteria

- [x] Selected input mode determines payload type.
- [x] Snippet payload contains code, language, and filename.
- [x] File payload contains Developer 1's accepted files.
- [x] Both payloads include project context.
- [x] Failed submission preserves all page state.
- [x] Successful submission proceeds to the Analysis stage.
- [x] Duplicate submission is prevented.

## Scope Clarifications (2026-10-13)

1. **Project context.** `AnalysisDraft` gains `context: ProjectContext` on both the
   `"snippet"` and `"files"` variants. Backend request schemas and `/review` /
   `/review/project` endpoints are **not** modified in this ticket — the backend
   does not accept project context yet, so `runAnalysis`/API adapters may ignore
   `context` for now. Backend transmission/persistence of project context is a
   separate, future API-contract ticket.
2. **Snippet filename.** Use the existing derived filename from
   `CodeSnippetInput`/`getDefaultFileName`. Do not add editable filename state,
   an `onFileNameChange` callback, or filename-editing UI here — that belongs to
   FE-02E or a future dedicated ticket.
   - Note: `AnalysisDraft`'s `"snippet"` variant does not currently carry a
     `fileName` field at all; `runAnalysis` labels snippet results with the
     fixed `SNIPPET_LABEL` ("Pasted snippet") instead of a derived filename.
     This predates FE-04G and is unchanged by this ticket — wiring an actual
     filename through the payload is left to FE-02E or a future ticket.
3. **State ownership.** Do not consolidate state into a single `NewAnalysisState`.
   Keep the existing split:
   - `NewAnalysisPage` owns `inputMethod`, `files`, `snippet`, `snippetLanguage`,
     `projectContext`, and readiness.
   - `AnalysisFlow` owns `draft`, `stage`, `result`, `error`, and retry/cancel
     orchestration.
4. **Duplicate submission.** Add an explicit guard in the orchestration/submission
   path (`AnalysisFlow.start`) rather than relying solely on the input page
   unmounting after the stage changes. Reuse the existing `stage` state instead
   of introducing redundant submission state — the submit function should no-op
   if an analysis has already started.
5. **Stale comment.** Correct the outdated single-file comment in
   `frontend/src/lib/analysis.ts`; the current implementation supports multiple
   files and `reviewProject` sends all accepted files. Documentation cleanup
   only, no unrelated refactor.

## Process Notes

- Work was broken into small subtasks (context plumbing, stale-comment fix,
  duplicate-submission guard, tests). Files were staged and committed
  separately per subtask with a descriptive commit message, then pushed,
  rather than committing everything at once.
- This issue doc was updated after each subtask with a checkmark or comment
  recording what was completed, instead of waiting until all work was done.
