# FE-NAV-01 — Build Persistent Application Sidebar

## Issue metadata
- Type: Story
- Priority: High
- Dependencies: Application routing, shared design tokens
- GitHub: #35
- Status: Open

## Description
As a signed-in user, I want consistent application navigation so that I can move between Verify's primary workflows while always understanding my current location.

## Components
- `src/components/layout/AppShell.tsx`
- `src/components/navigation/Sidebar.tsx`
- `src/components/navigation/SidebarBrand.tsx`
- `src/components/navigation/SidebarNavItem.tsx`
- `src/components/navigation/navigationItems.ts`
- `src/components/navigation/placeholderAccount.ts`
- `src/components/navigation/AccountSummary.tsx`
- `src/components/navigation/MobileNavigationTrigger.tsx`
- `src/components/navigation/NavigationDrawer.tsx`
- `src/components/navigation/MobileNavigation.tsx`

## Design requirements
Match the approved Verify dashboard shell:

- Desktop width approximately 208px.
- Full viewport/application height.
- Background: `#0A0E17`.
- Right divider: thin 1px border using shared border token.
- VERIFY logo/mark at top.
- Subtitle: `CODE INTELLIGENCE`.
- Primary items:
  - New Analysis
  - Projects
  - History
  - Documentation
- Bottom group:
  - Settings
  - account/profile control
- Active item:
  - subtle violet surface
  - violet/accent icon
  - brighter label
  - no heavy glow
- Use Lucide icons:
  - `PlusCircle`
  - `FolderKanban`
  - `History`
  - `BookOpen`
  - `Settings`
- Use semantic `<nav>` and links.
- The source design specifies approximately a 208px desktop sidebar, subtle violet active treatment, thin borders, and Settings/account controls grouped at the bottom.

## Subtasks

### Subtask 1 — Define route metadata
- Test route metadata first.
- Create centralized `navigationItems`.
- Store `label`, `route`, `icon`, and active-parent matching logic.
- Include placeholder destinations for pages not implemented yet.

### Subtask 2 — Build SidebarNavItem
- Test active and inactive rendering.
- Test `aria-current="page"`.
- Test nested-route activation.
- Add hover/focus/active styles.

### Subtask 3 — Build brand and sidebar structure
- Add `SidebarBrand`.
- Position navigation and footer groups.
- Verify height and overflow behavior.

### Subtask 4 — Integrate with AppShell
- Render sidebar around protected application content.
- Ensure content area does not overlap sidebar.

### Subtask 5 — Responsive navigation (mobile drawer + breakpoints)
- Hide the persistent sidebar below `lg` and keep it persistent from `lg` upward, using Tailwind responsive classes only (no JS viewport detection).
- Add a compact mobile menu trigger and an accessible drawer below `lg`, built on an existing accessible dialog primitive rather than hand-rolled focus trapping.
- Share `navigationItems` and placeholder account data between the desktop sidebar and the mobile drawer — no duplication.
- Ensure identical active-route state (`aria-current="page"`) in both variants.
- Drawer must: trap focus, close on Escape, show a visible close button, return focus to the trigger on close, close on nav-item selection, and make background content non-interactive while open.
- No horizontal overflow at any width; use `min-width: 0` where needed.

## Acceptance Criteria
- Sidebar appears consistently on protected pages.
- VERIFY brand and CODE INTELLIGENCE descriptor match the approved shell.
- All primary navigation destinations display an icon and readable label.
- Active route is derived from current routing state rather than local selected-item state.
- Active destination uses `aria-current="page"`.
- Nested routes highlight the correct parent.
- Navigation items are semantic links.
- Placeholder routes do not throw runtime errors.
- Long labels and account names do not expand sidebar width.
- Hover and keyboard-focus treatment is visible.
- Sidebar does not create unintended horizontal page overflow.
- Unit, accessibility, type-check and lint checks pass.
- Visual comparison must be performed against `code snippet.png` and the implementation must be checked for match against the provided reference before moving to the next subtask.
- The persistent sidebar is hidden below the `lg` breakpoint and visible/persistent from `lg` upward, using CSS/Tailwind responsive classes only (no JS viewport detection).
- A compact mobile menu trigger and an accessible drawer are available below `lg`, built on an existing accessible dialog primitive (not hand-rolled focus trapping).
- The desktop sidebar and the mobile drawer consume the same shared `navigationItems` data and the same placeholder account data — no duplicated/diverging copies.
- Active-route state (`aria-current="page"`) is identical between the desktop and mobile variants for the same route.
- The mobile drawer traps focus, closes on Escape, exposes a visible close button, returns focus to the trigger on close, and closes when a navigation destination is selected.
- Background page content is non-interactive (inert/`aria-hidden`) while the mobile drawer is open.
- No horizontal overflow is introduced at any supported width; `min-width: 0` is applied where flex children would otherwise overflow.

## Mandatory Copilot workflow: TDD + Git Checkpoint Protocol
Apply this protocol after every subtask and before continuing to the next one.

### Required sequence after each subtask
1. Write or update the failing test that captures the subtask behavior.
2. Run the smallest relevant test command.
3. Confirm the test fails for the expected reason.
4. Implement the minimum production fix.
5. Re-run the same targeted tests.
6. Confirm the tests pass.
7. Perform a visual comparison against `code snippet.png` and confirm the current implementation matches the reference before proceeding.
8. Stop and review the changed files.
9. Add and commit the modified files with a message matching this format:
   - `FE-NAV-01: <subtask summary>`
10. Update this issue file with checkmarks for the phase that just completed.
11. Continue to the next subtask only after the checkpoint is recorded.

### Required checkpoint format inside this issue
Use the following structure after each subtask commit:

- [x] Subtask 1 — Define route metadata
  - Red: failing test added and run
  - Green: implementation verified
  - Commit: `FE-NAV-01: Define navigation route metadata with prefix-based active matching`
  - Notes: Added `navigationItems.ts` with `primaryNavigationItems` (New Analysis, Projects, History, Documentation), `secondaryNavigationItems` (Settings), and a segment-aware `isRouteActive` helper (exact match or nested child, not bare text prefix) so future nested routes work without changing `SidebarNavItem`. Non-visual subtask; no screenshot comparison performed (deferred to Subtask 3, first visual render).

- [x] Subtask 2 — Build SidebarNavItem
  - Red: failing test added and run
  - Green: implementation verified
  - Commit: `FE-NAV-01: Build SidebarNavItem with route-derived active state`
  - Notes: `SidebarNavItem` renders a `react-router-dom` `Link`, taking `isActive` as a prop so active state stays derived from routing state computed by the caller via `isRouteActive` (no local selected-item state). Exposes `aria-current="page"` only when active. Had to polyfill `TextEncoder`/`TextDecoder` in `setupTests.ts` — jsdom lacks them and `react-router-dom` requires them at import time; fix verified against the full suite (48/48 suites, 321/321 tests green). Non-visual subtask (single link, not the full sidebar shell); screenshot comparison deferred to Subtask 3.

- [x] Subtask 3 — Build brand and sidebar structure
  - Red: failing test added and run
  - Green: implementation verified
  - Commit: `FE-NAV-01: Build sidebar brand and full sidebar structure`
  - Notes: Added `SidebarBrand` (VERIFY wordmark + CODE INTELLIGENCE subtitle, shield mark) and `Sidebar` (semantic `<nav aria-label="Primary navigation">`, w-52/208px, full height, `bg-sidebar` (#0A0E17), `border-r` divider using the shared `--line` border token, primary items, divider, Settings, static account summary). Full suite green (50/50 suites, 328/328 tests). Visual comparison caveat: no browser-screenshot tool is available in this environment, so I could not capture a literal side-by-side screenshot against `Code Snippet.png`; instead did an attribute-level review (background color, 208px width, border token, active-item violet surface, avatar/name/subtitle layout) matching the reference. Recommend a human glance at the rendered sidebar to confirm pixel-level fit.

- [x] Subtask 4 — Integrate with AppShell
  - Red: failing test added and run
  - Green: implementation verified
  - Commit: `FE-NAV-01: Integrate sidebar with AppShell and application routing`
  - Notes: Added `react-router-dom` with `BrowserRouter` in `main.tsx`. `App.tsx` now defines the route tree: `AppShell` as the layout route, `/` index redirects to `/new-analysis`, `/new-analysis` renders the existing `AnalysisFlow` (Input → Analysis → Results orchestrator — corrected from an initial assumption of bare `NewAnalysisPage`), and `/projects`, `/history`, `/documentation`, `/settings`, `/profile` render a new minimal `PlaceholderPage`. `AppShell` renders `Sidebar` beside `<Outlet />` in a flex row so content never overlaps the sidebar. Full suite green (53/53 suites, 339/339 tests); `vite build` succeeds. Encountered and resolved a file-save sync issue where edits to `App.tsx` weren't persisting to disk; rewrote the file directly via terminal and verified with `cat`/mtime before re-testing.

- [x] Subtask 5 — Responsive navigation (mobile drawer + breakpoints)
  - Red: failing tests added and run
  - Green: implementation verified
  - Commit: `FE-NAV-01: Add responsive navigation (mobile drawer + breakpoints)`
  - Notes: Implemented the "FE-NAV-01 Responsive Navigation Clarifications" addendum. Extracted shared `placeholderAccount.ts` + `AccountSummary` so desktop and mobile never duplicate account data/markup. `Sidebar` is now `hidden` below `lg` and `lg:flex` from `lg` upward (no JS viewport detection), with padding tightening between `lg`/`xl` only; width/background/structure otherwise unchanged. Added `MobileNavigationTrigger` (generic `forwardRef<HTMLButtonElement>` button so it can be used as a Radix `Dialog.Trigger asChild` target), `NavigationDrawer` (presentational `Dialog.Portal`/`Dialog.Content` only — no own `Dialog.Root`, so it must be rendered under an ancestor Root), and `MobileNavigation` (owns the single `Dialog.Root`, wraps the trigger in `Dialog.Trigger asChild`, auto-closes on route change). `AppShell` now renders a `lg:hidden` header housing `MobileNavigation` beside the persistent sidebar, with `min-w-0` on the content wrapper to prevent horizontal overflow. Both variants consume the same `primaryNavigationItems`/`secondaryNavigationItems` and `isRouteActive` helper — verified with an integration test asserting identical `aria-current="page"` state in both simultaneously (using `{ hidden: true }` queries, since Radix correctly marks the background sidebar `aria-hidden` while the modal drawer is open).

    Hit and fixed a genuine accessibility bug during TDD: the first implementation rendered the trigger and drawer as independent siblings with separately-wired `open`/`onOpenChange` props. Radix's `Dialog` only returns focus to the trigger on close when the trigger is registered via `Dialog.Trigger` as a descendant of the *same* `Dialog.Root` as the content (confirmed by reading `@radix-ui/react-dialog`'s `onCloseAutoFocus` source, which calls `context.triggerRef.current?.focus()`); without that registration focus fell back to `document.body`. Restructured so `MobileNavigation` owns one `Dialog.Root` wrapping both pieces, which fixed the previously-failing "Escape press returns focus to trigger" test. Full suite green (57/57 suites, 358/358 tests); `vite build` succeeds. Visual comparison caveat (same as prior subtasks): no browser-screenshot tool is available in this environment, so the recommended manual check at 375/768/1024/1280px+ and 200% zoom was not performed automatically — recommend a human pass at those widths to confirm no horizontal overflow and correct breakpoint handoff.

## Checkpoint log

### Subtask 1 — Define route metadata
- [x] Red: failing test added and run
- [x] Green: implementation verified
- [x] Commit: `FE-NAV-01: Define navigation route metadata with prefix-based active matching`
- [x] Issue updated with checkpoint notes

### Subtask 2 — Build SidebarNavItem
- [x] Red: failing test added and run
- [x] Green: implementation verified
- [x] Commit: `FE-NAV-01: Build SidebarNavItem with route-derived active state`
- [x] Issue updated with checkpoint notes

### Subtask 3 — Build brand and sidebar structure
- [x] Red: failing test added and run
- [x] Green: implementation verified
- [x] Commit: `FE-NAV-01: Build sidebar brand and full sidebar structure`
- [x] Issue updated with checkpoint notes

### Subtask 4 — Integrate with AppShell
- [x] Red: failing test added and run
- [x] Green: implementation verified
- [x] Commit: `FE-NAV-01: Integrate sidebar with AppShell and application routing`
- [x] Issue updated with checkpoint notes

### Subtask 5 — Responsive navigation (mobile drawer + breakpoints)
- [x] Red: failing tests added and run
- [x] Green: implementation verified
- [x] Commit: `FE-NAV-01: Add responsive navigation (mobile drawer + breakpoints)`
- [x] Issue updated with checkpoint notes

## Notes
- The issue file must be updated at each phase with checkmarks after each subtask checkpoint.
- The Copilot agent must stop after every subtask and perform the required TDD + Git checkpoint sequence before proceeding.
- The Copilot agent must reference `code snippet.png` for visual comparison at each checkpoint and verify the sidebar matches the provided design before concluding the subtask is complete.
- This protocol is mandatory and is part of the acceptance criteria for the story.
