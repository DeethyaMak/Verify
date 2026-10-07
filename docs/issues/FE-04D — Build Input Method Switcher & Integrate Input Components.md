# FE-04D — Build Input Method Switcher & Integrate Input Components

**Assignee:** Developer 2
**Priority:** High
**Estimate:** 2 points

## User Story

As a Verify user, I want to switch between uploading files and pasting code so that I can choose the input method appropriate for my analysis.

## Goal

Implement the **File Upload / Paste Code switcher shown at the top of the large input workspace** and use it to select which existing input component is visible.

## Findings: Already Implemented in FE-04A

FE-04A (commits `9555daf`, `5ff1d75`, and later visual-refinement commits on `feature/FE-04A`) already built most of this ticket's scope ahead of time:

- **`InputMethodTabs`** (`frontend/src/components/new-analysis/input-method-tabs.tsx`) — already implemented: two equal-width tabs (`File upload` / `Paste code`), `UploadCloud`/`Code2` icons, `role="tablist"`/`role="tab"`/`aria-selected`, and the selected/unselected visual treatment (violet border + raised surface vs. muted/dark) matching both reference screenshots.
- **`AnalysisInputWorkspace`** (`frontend/src/components/new-analysis/analysis-input-workspace.tsx`) — already implemented: renders `InputMethodTabs` above the active panel inside a single bordered card, supports both controlled (via `NewAnalysisPage`) and uncontrolled state, and defaults to `"upload"`.
- **`CodeSnippetInput` integration** — already wired in; selecting "Paste code" renders the completed FE-02 `CodeSnippetInput` component.
- **State/mode type** — the shared `AnalysisInputMethod` type already exists (`"upload" | "snippet"`) in `input-method-tabs.tsx` and is reused by `AnalysisPageHeader` (FE-04A) and `FlowContext`/`WorkflowStepper` (FE-04C). FE-04C explicitly decided **not** to rename it to `"files"` — see Clarification #1 in the FE-04C ticket. This ticket's original Mode Contract below is stale and has been corrected to match.

**What is genuinely still missing (this ticket's real remaining scope):**

- **`FileUploadPanel` is not yet integrated.** `AnalysisInputWorkspace` currently renders a `FileUploadPanelPlaceholder` (`frontend/src/components/new-analysis/file-upload-panel-placeholder.tsx`) — explicit "coming soon" placeholder with a note for Developer 1 about matching `CodeSnippetInput`'s footprint. Swapping this placeholder for the real `FileUploadPanel` once Developer 1 delivers it is the main remaining task.
- **Full ARIA tab keyboard semantics** (arrow-key roving focus between tabs per the WAI-ARIA Tabs pattern) are not implemented. Native `<button>` focus/Enter/Space activation already works, but there is no roving `tabIndex` or arrow-key navigation between tabs.
- **State preservation** can't yet be verified end-to-end: `ProjectContextCard` (FE-04A, sidebar) is still a layout placeholder with no real project name/goal/framework form fields, so there is nothing to "clear" yet. This remains an open dependency, not something this ticket can fully close until those fields exist.

## Components to Create

```text
InputMethodTabs       (existing — implemented in FE-04A, no changes needed)
AnalysisInputWorkspace (existing — implemented in FE-04A; swap FileUploadPanelPlaceholder for the real FileUploadPanel)
```

## Components to Integrate

```text
FileUploadPanel     // supplied by Developer 1 — NOT YET AVAILABLE; currently FileUploadPanelPlaceholder
CodeSnippetInput    // completed FE-02 component — already integrated (FE-04A)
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

Reuse the existing shared type already established in FE-04A/FE-04C — do not rename it to `"files"`:

```ts
// already defined in @/components/new-analysis/input-method-tabs
type AnalysisInputMethod = "upload" | "snippet";

const [inputMethod, setInputMethod] =
  useState<AnalysisInputMethod>("upload");
```

File mode (`"upload"`) is already the initial state in the existing `AnalysisInputWorkspace` implementation.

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

Note: this is already how `AnalysisInputWorkspace` is implemented today, using `"upload"`/`"snippet"` instead of `"files"`/`"snippet"`, and swapping `FileUploadPanelPlaceholder` for `CodeSnippetInput`.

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

- [x] Both tabs are always visible. *(FE-04A — `InputMethodTabs` always renders both tabs.)*
- [x] Only one input implementation is visible at a time. *(FE-04A — `AnalysisInputWorkspace` ternary.)*
- [x] Paste Code displays the completed `CodeSnippetInput`. *(FE-04A.)*
- [ ] File Upload displays Developer 1's `FileUploadPanel`. *(Still a placeholder — `FileUploadPanelPlaceholder`. Remaining work for this ticket.)*
- [ ] Mode switching does not clear project context. *(Not yet verifiable — `ProjectContextCard` has no real form fields yet.)*
- [x] Selected state matches the design. *(FE-04A visual-refinement commits already match both reference screenshots.)*
- [ ] Keyboard users can change input method. *(Basic button focus/Enter/Space works; full arrow-key roving-tab pattern not implemented.)*
- [ ] Tabs use appropriate ARIA semantics. *(`role="tablist"`/`role="tab"`/`aria-selected` already present; missing `aria-controls`/roving `tabIndex` for the full APG pattern.)*
- [x] No functionality from either child component is duplicated here. *(FE-04A — workspace only composes, doesn't reimplement.)*
