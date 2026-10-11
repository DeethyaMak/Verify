# FE-04D — Build Input Method Switcher & Integrate Input Components

**Assignee:** Developer 2
**Priority:** High
**Estimate:** 2 points

## User Story

As a Verify user, I want to switch between uploading files and pasting code so that I can choose the input method appropriate for my analysis.

## Goal

Implement the **File Upload / Paste Code switcher shown at the top of the large input workspace** and use it to select which existing input component is visible.

## Components to Create

```text
InputMethodTabs
AnalysisInputWorkspace
```

## Components to Integrate

```text
FileUploadPanel     // supplied by Developer 1
CodeSnippetInput    // completed FE-02 component
```

## Visual Requirements

The switcher should match both screenshots:

```text
┌────────────────────────────────────────────────────┐
│   File upload                  Paste code           │
└────────────────────────────────────────────────────┘
```

- Two equal-width options.
- `File upload` uses upload/cloud icon.
- `Paste code` uses code icon.
- Selected mode:
  - subtle raised surface
  - violet border/accent
  - brighter text
- Unselected mode:
  - dark background
  - muted text
- Switcher sits **inside the input workspace card**, above the active content.
- Maintain a small gap between the switcher and active panel.

## State

```ts
type AnalysisInputMethod = "files" | "snippet";

const [inputMethod, setInputMethod] =
  useState<AnalysisInputMethod>("files");
```

File mode should be the initial state unless the existing application requirements specify otherwise.

## Render Behavior

Conceptually:

```tsx
<AnalysisInputWorkspace>
  <InputMethodTabs
    value={inputMethod}
    onChange={setInputMethod}
  />

  {inputMethod === "files" ? (
    <FileUploadPanel />
  ) : (
    <CodeSnippetInput />
  )}
</AnalysisInputWorkspace>
```

Use the actual component contracts from FE-02 and Developer 1's implementation.

## Important Ownership Boundary

This ticket must **not implement**:

```text
FileDropzone
SelectedFilesPanel
CodeEditor
LanguageSelector
FormatCodeButton
FileNameDisplay
EditorStatusBar
```

Those belong to their respective input components.

## State Preservation

Changing input mode must **not clear**:

- project name
- primary goal
- framework

Snippet/file draft preservation should follow the existing input component contracts rather than resetting them by default.

## Acceptance Criteria

- [ ] Both tabs are always visible.
- [ ] Only one input implementation is visible at a time.
- [ ] Paste Code displays the completed `CodeSnippetInput`.
- [ ] File Upload displays Developer 1's `FileUploadPanel`.
- [ ] Mode switching does not clear project context.
- [ ] Selected state matches the design.
- [ ] Keyboard users can change input method.
- [ ] Tabs use appropriate ARIA semantics.
- [ ] No functionality from either child component is duplicated here.
