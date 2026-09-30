# FE-02D — Implement Code Snippet Interaction States

**Assignee:** Developer 2
**Priority:** Medium
**Estimate:** 2 points

## User Story

As a Verify user, I want the code input area to clearly communicate whether it is active, unavailable, loading, or invalid so that I understand how I can interact with it.

## Components to Update

- CodeSnippetInput
- CodeEditor
- CodeInputHeader
- LanguageSelector
- FormatCodeButton
- ValidationMessage

## States to Support

- Default
- Focused
- Populated
- Error
- Disabled
- Loading

## State Priority

When multiple states could apply at once, styling must resolve in this order so states don't visually fight each other. For example, a disabled input containing invalid code must look disabled first, not simultaneously disabled, focused, and erroneous.

```text
Disabled
   ↓
Loading
   ↓
Error
   ↓
Focused
   ↓
Populated
   ↓
Default
```

## Tasks / Acceptance Criteria

- Write tests for each interaction state before implementation.
- Add `disabled?: boolean` prop to `CodeSnippetInput`.
- When disabled:
  - Monaco is set to `readOnly`.
  - `LanguageSelector` is disabled.
  - `FormatCodeButton` is disabled.
  - Visual styling communicates that the entire input component is unavailable.
- Add `loading?: boolean` prop separate from `isFormatting`.
- While loading:
  - Prevent code editing.
  - Disable header controls.
  - Display an appropriate loading treatment.
- Do not use the editor loading state for the Analyze Code submission flow; analysis submission state is handled at the page level (FE-04D).
- Support both internal validation errors and externally supplied errors using an `error?: string | null` prop.
- Display error styling when either internal validation fails or an external error is present.
- Preserve the original code value when an external error occurs.
- Define populated state as `value.trim().length > 0`.
- Whitespace-only input must be treated as empty/not populated.
- Track focus from the Monaco editor itself (`onDidFocusEditorWidget` / `onDidBlurEditorWidget` or equivalent).
- Apply focused styling only when Monaco has editor focus.
- Interacting with `LanguageSelector` or `FormatCodeButton` must not trigger the editor-focused visual state.
- Use existing Verify design tokens to derive states where no dedicated mockup exists:
  - Focused → stronger accent/purple border or focus ring.
  - Error → existing destructive/error border and message treatment.
  - Disabled → reduced opacity, muted border/text, disabled cursor.
  - Loading → muted/read-only editor with subtle loading indicator or skeleton.
  - Populated → same visual treatment as default unless there is a specific reason to distinguish it.
- State styling should be controlled through props where the state originates outside the component.
- Internal component behavior may continue to derive states such as populated and validation from the current value.
- Implement the state priority ordering above so styles resolve deterministically when multiple states could apply.
- Maintain accessible contrast for all states.
- Support keyboard interaction in every state (including disabled/loading, which must not trap focus).
- Avoid placing page-level logic inside these components.

## Branch / Workflow Requirement

This issue must be implemented in small, verifiable steps.

Between each subtask that is added, commit with a clear message before starting the next subtask.

Required commit pattern:

- Commit after each TDD red test is added.
- Commit after each green implementation completes.
- Commit after each visual/UI refinement or review fix.
- Commit after any issue/fix discovered during review or validation.

Example workflow:

- FE-02D subtask 1 (red): add failing tests
- Commit message: `FE-02D subtask 1 (red): add failing tests for disabled state`
- FE-02D subtask 1 (green): implement minimal passing behavior
- Commit message: `FE-02D subtask 1 (green): implement disabled state across editor and header controls`

Continue this pattern between every subtask until the ticket is complete.

## Required References

This work must reference and align with:

- the repository skill file: `.github/skills/SKILL.md`
- the approved visual reference: `docs/issues/Code Snippet.png`

Where a state has no dedicated mockup (Focused, Error, Disabled, Loading), extend the approved dark developer-tool styling using Verify's existing design tokens rather than waiting for new visual references, per the guidance above.

## Suggested Subtasks

### Subtask 1: Disabled state

- Add failing tests asserting `disabled` prop behavior on `CodeSnippetInput`.
- Set Monaco to `readOnly` when disabled.
- Disable `LanguageSelector` and `FormatCodeButton` when disabled.
- Apply muted/reduced-opacity styling to communicate the whole component is unavailable.

### Subtask 2: Loading state

- Add failing tests asserting `loading` prop behavior, distinct from `isFormatting`.
- Prevent code editing and disable header controls while loading.
- Display a loading treatment (muted/read-only editor with subtle indicator).
- Confirm loading is not wired to the Analyze Code submission flow.

### Subtask 3: Error state (internal + external)

- Add failing tests covering internal validation errors and an externally supplied `error?: string | null` prop.
- Derive effective error state from either source.
- Apply existing destructive/error border and message treatment via `ValidationMessage`.
- Ensure the original code value is preserved when an external error occurs.

### Subtask 4: Populated state

- Add failing tests asserting populated styling only when `value.trim().length > 0`.
- Ensure whitespace-only input is treated as empty/not populated.

### Subtask 5: Focused state

- Add failing tests asserting focused styling is driven only by Monaco editor focus.
- Wire Monaco's editor focus/blur callbacks to track focus.
- Confirm interacting with `LanguageSelector` or `FormatCodeButton` does not trigger focused styling.

### Subtask 6: State priority and integration

- Add failing tests covering combined-state scenarios (e.g., disabled + invalid code, loading + populated).
- Implement the Disabled → Loading → Error → Focused → Populated → Default priority ordering so styles resolve deterministically.
- Verify keyboard interaction and accessible contrast across all states.
- Confirm no page-level logic has leaked into `CodeSnippetInput`, `CodeEditor`, `CodeInputHeader`, `LanguageSelector`, `FormatCodeButton`, or `ValidationMessage`.

## Definition of Done

- All six states (Default, Focused, Populated, Error, Disabled, Loading) are implemented, tested, and visually distinct per the design tokens above.
- `disabled`, `loading`, and `error` props exist on `CodeSnippetInput` and behave as specified.
- Disabling the component disables Monaco, `LanguageSelector`, and `FormatCodeButton` together.
- Loading is independent from `isFormatting` and is not used for the Analyze Code submission flow.
- Error state supports both internal validation and an external `error` prop, without corrupting the original code value.
- Populated is defined as non-whitespace content.
- Focused reflects Monaco editor focus only, not header control interaction.
- The Disabled → Loading → Error → Focused → Populated → Default priority order is implemented and tested.
- Styling follows the approved Verify design system and existing tokens; contrast remains accessible.
- Keyboard interaction is fully supported across all states.
- State is controlled through props where the state originates outside the component.
- The implementation references the skill guidance and visual reference as required.
- All related work is committed in small increments between subtasks as specified above.
