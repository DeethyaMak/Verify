# FE-04B — Implement File Upload Panel

## User Story

As a Verify user, I want to add source and configuration files by browsing or dragging them into the New Analysis page so that I can prepare a multi-file code review.

## Background

FE-04A added the New Analysis page and a `FileUploadPanelPlaceholder`. This ticket replaces that placeholder with the real file selection experience shown in the approved File Upload design. It should integrate into `AnalysisInputWorkspace` without changing the surrounding page layout or the Code Snippet input.

## Design Reference

![File Upload design](./File%20Upload.png)

- Figma source: https://www.figma.com/design/vS7DZVA8cGF0h8ny8QKQO9/Untitled?node-id=2-6247&t=NtzpvQaoTXxFErRo-0
- The checked-in image above is the local visual reference. Keep it in `docs/issues` and use this relative Markdown image link so the design is visible in repository previews.
- Follow the repository's `verify-code-snippet-ui` guidance in [.github/skills/SKILL.md](../../.github/skills/SKILL.md) for shared colors, typography, spacing, accessibility, and responsive behavior.

## Scope

- Create a reusable `FileUploadPanel` and replace `FileUploadPanelPlaceholder` in `AnalysisInputWorkspace`.
- Support file selection with both the system file picker and drag and drop.
- Show selected files in the upload panel, including their relative path when available, file type, size, and an action to remove each file.
- Enforce the visible design limits: up to 25 files and 10 MB total.
- Accept Python, JavaScript, TypeScript, and Java source files only. Keep the accepted extensions in one clearly defined allowlist (`.py`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.mts`, `.cts`, `.java`) and reject unsupported files with actionable inline feedback.
- Keep the upload panel within the existing workspace footprint. A long selection must scroll within the panel rather than expanding the overall page.
- Expose the selected files and validation/readiness state to the parent page through typed props and callbacks so the analysis page can use them later.

## Out of Scope

- Rebuilding the New Analysis page, input-method tabs, project context card, or analysis-ready card.
- Changes to `CodeSnippetInput` or the Paste Code flow.
- Sending files to a server, creating an analysis, or implementing backend endpoints.
- Repository browsing, folder uploads, archive extraction, or recursive directory traversal.
- Persisting selected files across page refreshes.

## Visual and Interaction Requirements

- Match the upload tab's selected/unselected treatment and the dropzone in the reference.
- Make the dropzone keyboard accessible and provide a visible focus indicator. Activating it with the keyboard opens the file picker.
- Provide a clear browse action and communicate the supported file count and total-size limits before selection.
- Show a distinct drag-over state without relying on color alone.
- Render selected files as compact rows with an icon, filename/path, type, readable size, and an accessible remove button.
- Show the selected-file count and combined size, matching the reference layout.
- Provide inline, screen-reader-announced feedback for invalid file type, file-count overflow, and total-size overflow. Do not silently drop rejected files.
- Do not add upload progress or imply that local selection has uploaded files to a server.
- Preserve valid selected files when another file is rejected. Prevent duplicate entries for the same file/path where practical.
- Ensure removing a file updates the list, count, combined size, validation state, and parent callback.
- Preserve the existing workspace dimensions and prevent horizontal page overflow. On narrow screens, keep controls usable and allow long file paths to wrap or truncate without hiding the remove action.

## Component Contract

Adapt names and types to existing project conventions, but keep the interface typed and controlled by the workspace/page:

```ts
type FileUploadPanelProps = {
  files: File[];
  onFilesChange(files: File[]): void;
  disabled?: boolean;
};
```

The implementation may expose a small validation helper if that keeps file rules testable independently. Do not duplicate file validation across the component and its parent.

## Acceptance Criteria

- [ ] The real `FileUploadPanel` replaces the placeholder without restructuring `AnalysisInputWorkspace`.
- [ ] Users can select files through the file picker and by dragging and dropping.
- [ ] File selection is limited to 25 accepted files and 10 MB combined; boundary values are tested.
- [ ] Unsupported file types and limit violations are explained inline and accessibly.
- [ ] Valid files remain selected when additional files are rejected.
- [ ] Each selected file can be removed, and all displayed totals and parent state update.
- [ ] The panel shows filename/path, file type, readable size, count, and combined size.
- [ ] The panel remains within the existing workspace footprint when empty and when many files are selected.
- [ ] Keyboard users can open the picker, understand drag/drop alternatives, and remove files.
- [ ] Selecting or removing files does not change the Paste Code behavior or the surrounding sidebar.
- [ ] Tests cover selection, drag/drop, invalid files, count/size boundaries, removal, accessibility, and layout integration.

## Suggested Subtasks

### Subtask 1: File rules and selection tests

- Define the supported extension allowlist based on the analysis service's accepted source/config inputs.
- Add tests for accepted/rejected extensions, the 25-file limit, the 10 MB aggregate limit, and duplicate handling.
- Implement a small pure validation helper if useful.

### Subtask 2: Dropzone and file picker

- Add tests for picker activation, keyboard interaction, drag-over feedback, and dropped files.
- Implement the accessible dropzone and native file picker integration.
- Ensure rejected files produce visible and announced feedback.

### Subtask 3: Selected-file list and removal

- Add tests for row metadata, aggregate count/size, and removing individual files.
- Implement the selected-file rows and synchronized parent updates.
- Verify that rejected files do not clear existing valid selections.

### Subtask 4: Workspace integration and visual review

- Replace the FE-04A placeholder with `FileUploadPanel`.
- Verify the panel's footprint, scrolling, and responsive behavior against the reference image.
- Run the focused tests, type check, and build; resolve any review feedback.

## Branch / Workflow Requirement

Implement this ticket in small, verifiable steps. Write tests before the corresponding implementation and commit each completed red/green pass and any visual refinement or review fix separately, using messages that identify `FE-04B` and the subtask.

## Definition of Done

- The File Upload tab presents a functional, accessible local file-selection panel matching the approved design.
- File type, count, and aggregate-size rules are enforced and tested.
- Selection state is exposed to the parent without coupling the panel to backend or analysis-submission behavior.
- The panel replaces the placeholder while preserving the existing page layout and Code Snippet flow.
- The reference design and skill guidance are followed.
