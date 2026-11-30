# FE-04A — Implement New Analysis Dashboard Layout

## Issue Reference

- GitHub issue: https://github.com/DeethyaMak/Verify/issues/4

## User Story

As a Verify user, I want a structured New Analysis dashboard so that I can provide code, add optional context, and begin an analysis from one screen.

## Goal

Implement the shared home-page layout visible in both approved designs.

This ticket builds the composition around the input components. It does not implement the file uploader or rebuild the code snippet editor.

## Scope Clarifications

- **AppShell**: Not built in this ticket, not even a stub. `NewAnalysisPage` must render standalone and be embeddable inside a future shared `AppShell` without internal restructuring.
- **FileUploadPanel**: Does not exist yet. Use a temporary placeholder/integration slot (no upload logic, no drag/drop, no file list) that can be swapped for the real component later without restructuring `AnalysisInputWorkspace`.
- **Routing**: Out of scope. `NewAnalysisPage` should render and be testable standalone, with no dependency on a router. It should be mountable at a route later without internal changes.
- **Sidebar cards**: `ProjectContextCard` and `AnalysisReadyCard` are built as layout placeholders matching the approved dimensions/structure (headings, spacing, placeholder blocks) — no real fields, validation, readiness logic, or CTA behavior yet.
- **Default input method**: `InputMethodTabs` defaults to **File Upload** on initial render, not Code Snippet.
- **Responsive scope**: Desktop layout only. Use flexible (not fixed) sizing so a later ticket can add tablet/mobile stacking; full responsive behavior is out of scope here.

## Components to Create

- NewAnalysisPage
- NewAnalysisLayout
- AnalysisInputWorkspace
- AnalysisSidebar

## Existing Components to Integrate

- CodeSnippetInput // Developer 2, FE-02
- FileUploadPanel // Developer 1 (not yet implemented — use a placeholder slot; see Scope Clarifications)

## Design Structure

The page content should follow this hierarchy (the surrounding `AppShell` is out of scope; this ticket starts at `NewAnalysisPage`):

```text
NewAnalysisPage
├── AnalysisPageHeader
│
└── NewAnalysisLayout
    ├── AnalysisInputWorkspace
    │   ├── InputMethodTabs (default: File Upload)
    │   └── Active input
    │       ├── FileUploadPanel placeholder
    │       └── CodeSnippetInput
    │
    └── AnalysisSidebar
        ├── ProjectContextCard (placeholder)
        └── AnalysisReadyCard (placeholder)
```

## Layout Requirements

Match the screenshots:

- Workspace header remains above page content.
- Main content begins underneath the workspace header.
- Desktop content uses a two-column layout:
  - flexible large input workspace on the left
  - narrow right sidebar on the right
- Right sidebar remains approximately 352px wide.
- Use approximately 20–24px between the two columns.
- Input workspace and sidebar cards align along their top edges.
- Do not force the left workspace to a fixed width.
- Prevent the code editor from expanding the overall page horizontally.
- Main page should be centered within the available workspace.
- Use flexible sizing (avoid brittle fixed widths) so a later ticket can add responsive/mobile stacking.

Note: persistent left navigation is part of the future `AppShell` and is not implemented in this ticket.

## Acceptance Criteria

- Page matches the overall structure of both approved screenshots.
- Left workspace expands to fill available space.
- Right sidebar maintains a stable desktop width.
- CodeSnippetInput can be inserted without changing its internal implementation.
- The FileUploadPanel placeholder slot can be replaced with the real component without restructuring the page.
- Sidebar content remains independent of selected input method.
- There is no unintended horizontal page scrolling.
- The two columns align correctly at desktop width.
- `NewAnalysisPage` renders standalone, without depending on `AppShell` or a router.
- `InputMethodTabs` defaults to File Upload on initial render.

## Out of Scope

- AppShell / persistent left navigation (separate ticket)
- Application routing
- Real `FileUploadPanel` implementation (drag/drop, file validation, file lists, upload state)
- Real `ProjectContextCard` / `AnalysisReadyCard` content, fields, and readiness logic
- Tablet/mobile responsive behavior (separate ticket)
- Monaco configuration
- Language selector implementation
- Format button implementation
- File dropzone implementation
- Selected-file rows

## Branch / Workflow Requirement

This issue must be implemented in small, verifiable steps.

Between each subtask that is added, commit with a clear message before starting the next subtask.

Required commit pattern:

- Commit after each TDD red test is added.
- Commit after each green implementation completes.
- Commit after each visual/UI refinement or review fix.
- Commit after any issue/fix discovered during review or validation.

Example workflow:

- FE-04A subtask 1 (red): add failing tests for page structure and desktop layout
- Commit message: `FE-04A subtask 1 (red): add layout structure tests for New Analysis page`
- FE-04A subtask 1 (green): implement minimal passing page layout
- Commit message: `FE-04A subtask 1 (green): implement New Analysis layout shell and alignment`

Continue this pattern between every subtask until the ticket is complete.

## Required References

This work must reference and align with:

- the repository skill file: `.github/skills/SKILL.md`
- the approved visual reference: `docs/issues/Code Snippet.png`

The implementation should use the skill guidance and match the approved layout, spacing, and composition shown in the design reference.

## Suggested Subtasks

### Subtask 1: New Analysis page shell and desktop structure

- Add failing tests for `NewAnalysisPage`, `NewAnalysisLayout`, `AnalysisInputWorkspace`, and `AnalysisSidebar` composition.
- Implement the page-level shell and desktop two-column layout.
- Confirm the header and page content alignment with the approved design.

### Subtask 2: Input workspace composition and card integration

- Add failing tests for the active input panel composition, including default-tab behavior.
- Integrate `CodeSnippetInput` and a `FileUploadPanel` placeholder slot without coupling the page to either component's internal implementation.
- Default `InputMethodTabs` to File Upload on initial render.
- Ensure the workspace remains flexible and does not create horizontal overflow.

### Subtask 3: Sidebar placement and independent content

- Add failing tests for the right sidebar width and top alignment.
- Implement `ProjectContextCard` and `AnalysisReadyCard` as layout placeholders (correct dimensions/structure, no business logic) within a stable desktop-width panel.
- Keep sidebar content independent from the selected input method.

### Subtask 4: Final layout validation and review polish

- Run the focused UI/layout test pass.
- Check spacing, alignment, and desktop responsiveness against the approved screenshots.
- Resolve any review feedback and commit the final refinements before merging.

## Definition of Done

- The New Analysis page matches the approved desktop structure.
- The left workspace and right sidebar align correctly at desktop width.
- The page maintains stable layout without horizontal scrolling.
- The input components can be inserted without page-level knowledge of their internals.
- The sidebar remains independent of selected input method.
- The work references the required skill guidance and visual design reference.
- All related work is committed in small increments between subtasks as specified above.
