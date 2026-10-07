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

## Acceptance Criteria

- [ ] Selected input mode determines payload type.
- [ ] Snippet payload contains code, language, and filename.
- [ ] File payload contains Developer 1's accepted files.
- [ ] Both payloads include project context.
- [ ] Failed submission preserves all page state.
- [ ] Successful submission proceeds to the Analysis stage.
- [ ] Duplicate submission is prevented.
