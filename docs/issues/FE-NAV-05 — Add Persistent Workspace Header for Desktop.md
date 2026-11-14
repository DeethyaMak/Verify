# FE-NAV-05 — Add Persistent Workspace Header for Desktop

## Issue metadata
- Type: Story
- Priority: Medium
- Dependencies: FE-NAV-01, FE-NAV-04
- GitHub: #70
- Estimate: 1–2 points
- Status: Not started

## Description / User Story
As a Verify user on desktop, I want a persistent workspace header above the main content so that I can always see my current location in the application without relying only on the sidebar.

## Goal
Add a persistent desktop workspace header that hosts the route-driven breadcrumb from FE-NAV-04.

This ticket should extend the existing application shell without changing the breadcrumb's route-mapping logic.

## Design Clarifications (resolved before implementation)
These answer the open questions raised during ticket review and supersede any conflicting detail earlier in this ticket.

1. **Reuse `Breadcrumb.tsx` as-is.** FE-NAV-04 built `frontend/src/components/navigation/Breadcrumb.tsx`, not `WorkspaceBreadcrumbs.tsx`. Reuse it unmodified inside the new `WorkspaceHeader`. Do not rename/move it solely to match this ticket's suggested filename, and do not recreate route-mapping logic.
2. **Breadcrumb renders in both headers.** `Breadcrumb` stays in the existing mobile-only header *and* is added to the new desktop `WorkspaceHeader`. Both headers — and both `nav[aria-label="Breadcrumb"]` landmarks — may exist in the DOM simultaneously; responsive CSS classes control which is visually shown. Tests must scope queries to the relevant header (or use `getAllByRole`) rather than assuming a single breadcrumb landmark. Do not remove the mobile breadcrumb just to avoid duplicate landmarks in jsdom.
3. **Background token.** `WorkspaceHeader` uses `bg-sidebar` to match the existing mobile shell chrome, plus the shared thin bottom border (`border-b`, default `border` token) already used elsewhere in `AppShell`.
4. **Header height.** Use `h-16` (64px).
5. **No sticky positioning.** `AppShell` already keeps header-level chrome outside the independently scrolling `<main>` region, so `WorkspaceHeader` does not need (and should not add) `sticky`/`top-0` positioning.
6. **Horizontal gutter.** Use `px-6` as the desktop header's horizontal gutter. Do not refactor existing page-level padding in this ticket — approximate alignment with page content is acceptable; page-wide gutter normalization can be a future follow-up.
7. **Single shared breakpoint.** Use the existing `lg` breakpoint consistently: below `lg` shows the mobile header/navigation; `lg` and above shows the persistent sidebar + desktop `WorkspaceHeader`.
8. **Responsive test style.** Follow the repo's existing responsive test pattern (Tailwind class-name assertions, e.g. `lg:hidden` / `hidden lg:flex`) rather than adding viewport/matchMedia test infrastructure. Manual browser validation remains required for real layout behavior (per Subtask 5).

## Components
- `frontend/src/components/layout/AppShell.tsx` (exists — integrate the new desktop header above `<main>`, to the right of the persistent sidebar, without disturbing the existing mobile-only `<header>`)
- `frontend/src/components/layout/WorkspaceHeader.tsx` (new — desktop-only persistent header shell, `hidden lg:flex`, reusing `Breadcrumb` from FE-NAV-04)
- `frontend/src/components/navigation/Breadcrumb.tsx` (exists from FE-NAV-04 — reused as-is in both the mobile header and the new `WorkspaceHeader`; not renamed to `WorkspaceBreadcrumbs.tsx`)

## Desktop Design
The desktop layout should become:

```
┌───────────────┬─────────────────────────────────────────┐
│               │ Workspace > Code Review                 │
│               ├─────────────────────────────────────────┤
│   Sidebar     │                                         │
│   ~208px      │              Page Content               │
│               │                                         │
│               │                                         │
└───────────────┴─────────────────────────────────────────┘
```

### Header placement
- Persistent across desktop protected/application pages.
- Located above `<main>`.
- Begins immediately to the right of the persistent sidebar.
- Does not overlap or sit beneath the sidebar.
- Main content begins below the header.

### Design Requirements
- Match Verify's existing dark developer-tool aesthetic.
- Header height should be approximately 64–68px.
- Background should use the application canvas/surface treatment.
- Bottom border: thin 1px shared border token.
- Avoid heavy shadows.
- Keep breadcrumb aligned with the page-content gutter.
- Use Inter for breadcrumb/header text.
- Header should visually remain subordinate to page-level headings.
- Do not create a traditional large navbar.

### Breadcrumb
Reuse FE-NAV-04 behavior:

```
Workspace > Code Review
Workspace > Projects
Workspace > History
Workspace > Documentation
Workspace > Profile
Workspace > Settings
```

`Workspace` remains non-interactive for now.

## Responsive Behavior

### Desktop (lg+ or the project's established sidebar breakpoint)
Show: Persistent Sidebar + Persistent `WorkspaceHeader`.

### Narrow
- Do not render a second desktop header.
- Continue using the existing narrow/mobile header behavior from navigation work, including the mobile menu trigger.
- The desktop header and mobile header should not render simultaneously.

## Current Scope
This ticket should include:
- desktop header structure
- breadcrumb placement
- `AppShell` integration
- responsive desktop/mobile handoff
- layout spacing
- overflow/truncation behavior

## Out of Scope
Do not add:
- system-status indicator
- notification button
- notification panel
- search
- workspace selector
- user/account controls
- new breadcrumb routing logic
- third-level breadcrumbs

Those can be separate tickets if needed.

## Subtasks

### Subtask 1 — Add Desktop Header Layout Tests
- [x] Write failing tests first for:
  - desktop `WorkspaceHeader` presence
  - breadcrumb rendering inside header
  - desktop/mobile visibility contract
  - `<main>` remaining separate from the header
- [x] Then implement the minimal header shell.

### Subtask 2 — Integrate Breadcrumb
- [x] Reuse `Breadcrumb`/`WorkspaceBreadcrumbs` from FE-NAV-04.
- [x] Do not duplicate route-to-label metadata.
- [x] Verify route changes update the desktop breadcrumb.
- [x] Verify `/new-analysis` displays `Workspace > Code Review`.

### Subtask 3 — Integrate with AppShell
- [x] Place header above page content.
- [x] Ensure sidebar remains full-height.
- [x] Ensure the header begins to the right of the sidebar.
- [x] Prevent header/main overlap.
- [x] Keep main content independently scrollable if that is the existing shell behavior.

### Subtask 4 — Responsive Handoff
- [x] Desktop shows persistent header.
- [x] Narrow layouts retain the existing mobile header.
- [x] Ensure only one header pattern is visible at a time.
- [x] Verify resizing does not create duplicate breadcrumb UI.

### Subtask 5 — Overflow & Visual Validation
- [x] Test and manually verify:
  - [x] long breadcrumb labels truncate safely (manually confirmed)
  - [x] no page-level horizontal overflow (manually confirmed)
  - [x] header remains usable at 200% zoom (manually confirmed)
  - [x] focus indicators are not clipped (manually confirmed)
  - [x] page content aligns with header gutter (automated: `px-6` contract test)
  - [x] desktop widths match the approved shell proportions (automated: `w-52` sidebar contract test)

## Acceptance Criteria
- [x] A persistent workspace header appears on desktop application pages.
- [x] Header is positioned above the main content and to the right of the persistent sidebar.
- [x] Header reuses the route-driven breadcrumb from FE-NAV-04.
- [x] `/new-analysis` displays `Workspace > Code Review`.
- [x] Projects, History, Documentation, Profile, and Settings display their correct breadcrumb labels.
- [x] Breadcrumb state remains synchronized with sidebar route state.
- [x] Desktop and mobile headers are mutually exclusive at their respective breakpoints.
- [x] Main page content does not overlap the header.
- [x] Header does not introduce unintended horizontal overflow. (manually confirmed)
- [x] Long breadcrumb labels truncate without resizing or overlapping the layout. (manually confirmed)
- [x] Header remains readable and usable at 200% browser zoom. (manually confirmed)
- [x] No placeholder status/notification controls are introduced.
- [x] Existing mobile navigation behavior remains unchanged.
- [x] Relevant tests, type-check, lint, and manual visual validation pass.

## Mandatory Copilot workflow: TDD + Git Checkpoint Protocol
Apply this protocol after every subtask and before continuing to the next one.

### Required sequence after each subtask
1. Add/update the failing test first.
2. Run the focused test and confirm the expected failure.
3. Implement the minimum production change.
4. Re-run focused tests.
5. Run relevant type-check/lint checks.
6. Review only the files modified for that subtask.
7. Stop.
8. Stage only those files (do not use `git add .`).
9. Commit with:
   - `FE-NAV-05 subtask N (red|green|review): <summary>`
10. Push the current feature branch.
11. Update this issue with the completed checkpoint.
12. Stop again before beginning the next subtask.

Do not batch unrelated subtasks or modify FE-NAV-04 breadcrumb logic unless an integration bug is discovered.

### Required checkpoint format inside this issue
Use the following structure after each subtask commit and push:

- [x] Subtask 1 — Add Desktop Header Layout Tests
  - Red: added `WorkspaceHeader.test.tsx` (new) covering header-landmark presence, breadcrumb rendering inside the header, the `hidden lg:flex` responsive class contract, and that the header renders no `<main>` of its own. Confirmed failing (`TS2307: Cannot find module '@/components/layout/WorkspaceHeader'`).
  - Green: implemented a minimal `WorkspaceHeader.tsx` (`<header className="hidden h-16 shrink-0 items-center border-b bg-sidebar px-6 lg:flex">` wrapping the existing `Breadcrumb`). All 4 new tests passed; full suite: 74 suites / 496 tests passed; `tsc -b` and `eslint` clean on both files.
  - Commit: `FE-NAV-05 subtask 1 (green): Add WorkspaceHeader shell with desktop layout tests`
  - Push: `feature/FE-NAV-05`
  - Notes: Not yet wired into `AppShell` — that integration is Subtask 3, per scope. Styling values (`h-16`, `bg-sidebar`, `px-6`, `lg` breakpoint) follow Design Clarifications #3/#4/#6/#7 above.

- [x] Subtask 2 — Integrate Breadcrumb
  - Red: N/A — `WorkspaceHeader` already composes the existing `Breadcrumb` with no component-local state (same situation as FE-NAV-04 subtask 4), so there was no behavior left to make fail; this subtask adds regression/integration coverage rather than new production code.
  - Green: added `WorkspaceHeader.routing.test.tsx` verifying `/new-analysis` shows `Workspace` + `Code Review` (asserted as two text fragments since the `>` separator is a `ChevronRight` icon, not a literal character, per FE-NAV-04), each of Projects/History/Documentation/Profile/Settings resolves its correct label inside the header, and a route change (`navigate`) updates the header's breadcrumb. All 7 tests passed on first run. Full suite: 75 suites / 503 tests passed; `tsc -b` and `eslint` clean.
  - Commit: `FE-NAV-05 subtask 2 (green): Verify WorkspaceHeader breadcrumb resolves and updates per route`
  - Push: `feature/FE-NAV-05`
  - Notes: No second route-to-label mapping was introduced; `WorkspaceHeader` continues to delegate entirely to FE-NAV-04's `Breadcrumb`/`getBreadcrumbLabel`.

- [x] Subtask 3 — Integrate with AppShell
  - Red: added `AppShell.workspaceHeader.test.tsx` asserting the desktop `WorkspaceHeader` (queried via a `workspace-header` test id, added to disambiguate it from the existing mobile header's implicit `banner` role) is present, is a DOM sibling of `<main>` (not nested in/around it), is not nested inside `Sidebar`, appears before `<main>` in document order, and that `<main>`'s `overflow-y-auto` and `Sidebar`'s `h-screen` class contracts are unchanged. Confirmed a true failing run first (4/7 failing on `getByTestId("workspace-header")` not found) after initially discovering a flawed first draft of these tests passed by accident against the existing mobile header's implicit `banner` role.
  - Green: added `data-testid="workspace-header"` to `WorkspaceHeader.tsx` and rendered `<WorkspaceHeader />` in `AppShell.tsx` between the existing mobile-only `<header>` and `<main>`. Discovered and fixed a pre-existing `AppShell.test.tsx` test that queried `getByRole("navigation", {name: /breadcrumb/i})` unscoped — now ambiguous with two breadcrumb landmarks in the DOM — by scoping it to the mobile header via `within()`, per Design Clarification #2 (do not remove the mobile breadcrumb). Full suite: 76 suites / 510 tests passed; `tsc -b` and `eslint` clean.
  - Commit: `FE-NAV-05 subtask 3 (green): Integrate WorkspaceHeader into AppShell above main`
  - Push: `feature/FE-NAV-05`
  - Notes: `WorkspaceHeader` and the mobile header both remain permanently in the DOM (CSS-only `hidden lg:flex` / `lg:hidden` toggle), matching the established `Sidebar`/`MobileNavigation` pattern and Design Clarification #2/#7. No sticky positioning was added, per Design Clarification #5 — `WorkspaceHeader` sits in the fixed (non-scrolling) flex column alongside the mobile header, above the independently-scrolling `<main>`.

- [x] Subtask 4 — Responsive Handoff
  - Red: N/A — the desktop/mobile handoff contract was already satisfied by Subtask 3's implementation (complementary `lg:hidden` / `hidden lg:flex` classes on the two headers), so there was no behavior left to make fail; this subtask adds dedicated regression coverage for the handoff contract itself, following the same "no genuine red" precedent as FE-NAV-04 subtask 4.
  - Green: added `AppShell.responsiveHandoff.test.tsx` asserting (1) the mobile header's and `WorkspaceHeader`'s responsive classes are complementary (`lg:hidden` vs. `hidden`+`lg:flex`, with neither accidentally also carrying the other's class), (2) exactly two breadcrumb landmarks exist in the DOM (one per header, never more), and (3) a real route change via `navigate()` still leaves exactly one breadcrumb per header with no duplication. All 3 passed on first run (after fixing an initial test-authoring mistake where `rerender()` with new `MemoryRouter initialEntries` doesn't actually navigate, since `initialEntries` is only read on first mount — replaced with a `useNavigate()`-driven harness matching the pattern already used in `Breadcrumb.routing.test.tsx`/`WorkspaceHeader.routing.test.tsx`). Full suite: 77 suites / 513 tests passed; `tsc -b` and `eslint` clean.
  - Commit: `FE-NAV-05 subtask 4 (green): Add regression coverage for desktop/mobile header handoff`
  - Push: `feature/FE-NAV-05`
  - Notes: Per Design Clarification #8, no viewport/matchMedia simulation was added — this remains class-assertion-based like the rest of the repo. Manual resize verification remains required and is covered in Subtask 5.

- [x] Subtask 5 — Overflow & Visual Validation
  - Red: N/A — the automatable parts of this subtask (truncation/gutter/proportion class contracts) were already satisfied by Subtasks 1–3's implementation, so there was no behavior left to make fail; this subtask adds regression coverage for those contracts and requires manual visual confirmation for the parts that cannot be expressed as jsdom class assertions.
  - Green: added `WorkspaceHeader.overflow.test.tsx` asserting (1) the breadcrumb's `min-w-0`/`flex-1` (nav) and `min-w-0`/`truncate` (current-label span) contract is preserved once composed inside `WorkspaceHeader`, (2) the header's horizontal gutter is `px-6` per Design Clarification #6, and (3) the persistent sidebar keeps its approved `w-52` (208px) width alongside the desktop header. All 3 passed on first run. Full suite: 78 suites / 516 tests passed; `tsc -b` and `eslint` clean.
  - Commit: `FE-NAV-05 subtask 5 (green): Add overflow/gutter/proportions regression coverage`
  - Push: `feature/FE-NAV-05`
  - Notes: Long breadcrumb labels, real page-level horizontal overflow, 200% browser zoom usability, and unclipped focus indicators are not meaningfully simulable in jsdom (no real layout/paint) and were **manual-only** checks, consistent with Design Clarification #8. The dev server was started (`npm run dev` on `frontend/`) and `/new-analysis` opened in a browser for manual confirmation. User confirmed all manual visual checks pass: long-label truncation at real widths, no page-level horizontal scroll, 200% zoom usability, and unclipped focus rings on the breadcrumb/header.

## Final verification
All 5 subtasks complete. Full automated suite: 78 suites / 516 tests passing; `tsc -b` and `eslint` clean across all touched files. Manual visual validation (truncation at real widths, no page-level horizontal overflow, 200% zoom usability, unclipped focus indicators) confirmed by the user in-browser. All Acceptance Criteria above are satisfied. Ticket is complete.

## Checkpoint log
- Subtask 1 — commit `4c5ff7d`, pushed to `feature/FE-NAV-05`.
- Subtask 2 — commit `e60ecad`, pushed to `feature/FE-NAV-05`.
- Subtask 3 — commit `977ca59`, pushed to `feature/FE-NAV-05`.
- Subtask 4 — commit `0da91cd`, pushed to `feature/FE-NAV-05`.
- Subtask 5 — commit `552dfd8` (automated coverage), commit `c25417b` (checklist status update), pushed to `feature/FE-NAV-05`.
- Final checklist/manual-confirmation update — this commit.

## Notes
- FE-NAV-01 is a hard dependency (persistent sidebar + shared navigation metadata).
- FE-NAV-04 is a hard dependency (route-driven breadcrumb component and `getBreadcrumbLabel` metadata).
- Do not recreate breadcrumb route-mapping logic; reuse the existing `Breadcrumb` component and `navigationItems.ts` metadata from FE-NAV-04.
- Per FE-NAV-04 Design Clarification #1, no persistent desktop header existed prior to this ticket — this is net-new desktop UI, while the existing mobile-only header behavior must remain unchanged.
- Each subtask requires a mandatory checkpoint: test, implement, commit, push, then update this issue file before moving forward.
- The Copilot agent must stop after every subtask and complete the required TDD + Git checkpoint sequence before proceeding.
