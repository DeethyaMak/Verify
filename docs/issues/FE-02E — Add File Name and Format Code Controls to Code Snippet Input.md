# FE-02E — Add File Name and Format Code Controls to Code Snippet Input

## User Story

As a Verify user, I want to see the name of the code source and format my pasted code according to the selected programming language so that the editor is easier to understand and the code is consistently formatted before analysis.

## Scope

This ticket focuses on the code snippet input surface used before analysis. The work should keep the implementation isolated within the editor input itself and should not depend on the full AnalysisInputPage.

## Components to Create / Update

- CodeInputHeader
- FileNameDisplay
- FormatCodeButton
- CodeSnippetInput
- LanguageSelector

## Requirements and Acceptance Criteria

- Write component and interaction tests first.
- Add a header above the code editor that displays the current file name or snippet name.
- Display a sensible default file name when code is pasted without an uploaded file.
- Update the displayed file name when source/file information is available.
- Place the Format Code action next to the LanguageSelector, matching the wand icon shown in the approved UI design.
- Add accessible tooltip/label such as “Format code” to the icon button.
- Format pasted code according to conventions for the currently selected language.
- Initially support formatting for:
  - Python
  - Java
  - JavaScript
  - TypeScript
- Replace the editor contents with the formatted result after successful formatting.
- Preserve the currently selected language after formatting.
- Disable the Format Code button when:
  - the editor is empty,
  - the editor contains only whitespace,
  - formatting is already in progress.
- Show a visible loading/processing state while formatting.
- Prevent multiple formatting actions from running at the same time.
- Handle formatting failures without deleting or corrupting the user's original code.
- Display an inline error or non-blocking message if formatting fails.
- Keep formatting logic separate from the visual FormatCodeButton component so the formatter can be tested independently.
- Ensure the file name display and format action work within CodeSnippetInput without depending on the full AnalysisInputPage.

## Suggested Utilities / Services

- formatCode(code, language)
- getDefaultFileName(language)
- FormatCodeButton
- FileNameDisplay

A useful behavior for the default filename would be:

- Python → snippet.py
- Java → Snippet.java
- JavaScript → snippet.js
- TypeScript → snippet.ts

## Branch / Workflow Requirement

This issue must be implemented in small, verifiable steps.

Between each subtask that is added, commit with a clear message before starting the next subtask.

Required commit pattern:

- Commit after each TDD red test is added.
- Commit after each green implementation completes.
- Commit after each visual/UI refinement or review fix.
- Commit after any issue/fix discovered during review or validation.

Example workflow:

- FE-02E subtask 1 (red): add failing tests
- Commit message: `FE-02E subtask 1 (red): add failing tests for file name display and format code controls`
- FE-02E subtask 1 (green): implement minimal passing behavior
- Commit message: `FE-02E subtask 1 (green): implement default file name and format action state`

Continue this pattern between every subtask until the ticket is complete.

## Required References

This work must reference and align with:

- the repository skill file: `.github/skills/SKILL.md`
- the approved visual reference: `docs/issues/Code Snippet.png`

The implementation should use the skill guidance and match the approved dark developer-tool styling, spacing, and control placement shown in the design reference.

## Suggested Subtasks

### Subtask 1: File name display and default filename behavior

- Add failing tests for `FileNameDisplay` and default filename generation.
- Implement `getDefaultFileName(language)`.
- Add the file-name header above the editor.
- Ensure the display updates from source/file metadata when available.

### Subtask 2: Format button behavior and visual placement

- Add failing tests for `FormatCodeButton` behavior and accessibility.
- Add the Format Code action next to the `LanguageSelector`.
- Add tooltip/label support and proper disabled states.
- Match the approved wand icon and layout from the UI design reference.

### Subtask 3: Formatting service and code transformation

- Add failing tests for `formatCode(code, language)`.
- Implement the formatter for Python, Java, JavaScript, and TypeScript.
- Ensure language selection remains unchanged after successful formatting.
- Preserve the original code on formatting failure.

### Subtask 4: Integration into CodeSnippetInput

- Wire the file name display and format action into `CodeSnippetInput`.
- Keep formatter logic independent from the button component.
- Ensure the feature works in isolation without the full AnalysisInputPage.
- Verify keyboard and loading/error behaviors.

## Definition of Done

- The editor shows a sensible snippet/file label above the code area.
- The user can format code according to the selected language.
- Formatting is safe, debounced from duplicate actions, and fails gracefully.
- The UI matches the approved developer-tool design and spacing.
- Tests cover behavior, accessibility, and real formatting logic.
- The implementation references the skill guidance and visual reference as required.
- All related work is committed in small increments between subtasks as specified above.
