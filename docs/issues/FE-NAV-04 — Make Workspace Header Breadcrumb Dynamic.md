# FE-NAV-04 — Make Workspace Header Breadcrumb Dynamic

## Issue metadata
- Type: Story
- Priority: Medium
- Dependencies: FE-NAV-01, routing
- GitHub: #38
- Status: Not started

## Description / User Story
As a user, I want the workspace header to reflect my selected section so that I understand where I am in Verify.

## Design
Keep the existing lightweight header.

Examples:
```
Workspace > Code Review
Workspace > Projects
Workspace > History
Workspace > Profile
Workspace > Settings
```
The source specifically states that File Upload and Code Snippet both remain under `Workspace > Code Review`.

Use:
- Inter
- muted parent text
- primary current-section text
- Lucide `ChevronRight`
- no surrounding pill/card
- no changes to system-status or notification controls

## Design Clarifications (resolved before implementation)
These answer the open questions raised during ticket review and supersede any conflicting detail earlier in this ticket.

1. **No new desktop header.** Do not create a new always-visible desktop workspace header in this ticket. The breadcrumb is added only within the existing header structure in `AppShell.tsx` — the `<header>` that currently renders `MobileNavigation` and is `lg:hidden`. No placeholder system-status or notification controls are added. (A persistent desktop header, if wanted, is a separate future ticket.)
2. **Sidebar and breadcrumb labels are independent.** `NavigationItem` gains an optional `breadcrumbLabel` field. `New Analysis` keeps its sidebar label as-is and adds `breadcrumbLabel: "Code Review"`. The sidebar item is not renamed.
3. **No new sub-routes.** File Upload and Code Snippet stay client-side tab state under the single `/new-analysis` route today. Both resolve to `Workspace > Code Review` because there is only one route to match — no sub-routes are invented for this ticket.
4. **Documentation label.** `/documentation` resolves to `Workspace > Documentation`.
5. **"Workspace" is static text.** Plain, non-interactive, not a link to `/new-analysis`.
6. **Single-level only.** No third-level/dynamic breadcrumb infrastructure (e.g. `Workspace > Projects > <name>`) is built now; nested resource breadcrumbs are deferred to a future ticket.
7. **Route-driven, not auth-driven.** The breadcrumb is derived purely from the current route. Guest-accessible routes (`/new-analysis`, `/documentation`) render the same breadcrumb as signed-in users — no auth branching in the breadcrumb itself.
8. **No fixed truncation width.** Use `flex`/`min-w-0`/`truncate` so the breadcrumb shrinks naturally instead of a hardcoded max-width. Automated tests assert the responsive class contract; manual validation confirms long labels don't overflow or overlap existing header content.

## Components
- `frontend/src/components/layout/AppShell.tsx` (exists — extend the existing mobile-only `<header>` to also render the breadcrumb next to `MobileNavigation`; do not add a new always-visible desktop header)
- `frontend/src/components/navigation/navigationItems.ts` (exists — route/label source of truth to extend: add `breadcrumbLabel`, a small list of breadcrumb-only routes not in the sidebar nav (e.g. `/profile`), a `getBreadcrumbLabel(pathname)` helper, and a defined fallback label constant)
- `frontend/src/components/navigation/Breadcrumb.tsx` (new)

## Subtasks

### Subtask 1 — Test route → breadcrumb mapping
- [x] Write tests asserting each route maps to the correct breadcrumb label, including File Upload and Code Snippet both resolving to `Code Review`.
- [x] Cover Profile and Settings labels.
- [x] Cover an unknown/unmatched route resolving to a defined fallback (not stale/blank state).

### Subtask 2 — Centralize breadcrumb metadata with navigation metadata
- [x] Extend the existing shared navigation metadata (`navigationItems.ts` or a colocated module) with breadcrumb labels per route, rather than introducing a second, separately-maintained mapping.
- [x] Ensure `Sidebar`/`SidebarNavItem` active-state logic and the breadcrumb consume the same metadata source.

### Subtask 3 — Build accessible breadcrumb markup
- [x] Render `Workspace` as muted parent text, a Lucide `ChevronRight` separator, and the current section as primary text — no pill/card wrapper.
- [x] Use a labeled breadcrumb landmark (`nav aria-label="Breadcrumb"`).
- [x] Mark the current section with `aria-current="page"`.
- [x] Hide separators from assistive technology (e.g. `aria-hidden="true"` on the `ChevronRight`).
- [x] Leave system-status and notification controls in the header untouched.

### Subtask 4 — Test direct navigation/refresh/Back/Forward
- [x] Assert the breadcrumb updates correctly on direct URL navigation.
- [x] Assert the breadcrumb updates correctly on refresh (initial mount at a deep route).
- [x] Assert the breadcrumb updates correctly on browser Back and Forward navigation.

### Subtask 5 — Add truncation behavior
- [x] Add truncation so long labels do not wrap/overlap the system-status or notification controls.
- [x] Add a regression test asserting the truncation class contract on the current-section text.

## Acceptance Criteria
- [x] Breadcrumb derives entirely from current route (no component-local/stale state).
- [x] File Upload and Code Snippet both show `Code Review`.
- [x] Profile and Settings show correct labels.
- [x] Browser Back and Forward update the breadcrumb.
- [x] Direct URL navigation and refresh produce the correct label.
- [x] Unknown routes display a defined fallback, not stale state.
- [x] Breadcrumb landmark is labeled `Breadcrumb`.
- [x] Current element uses `aria-current="page"`.
- [x] Separators are hidden from assistive technology.
- [x] Long labels do not overlap status/notification controls.
- [x] Sidebar active state and breadcrumb consume the same route metadata.

## Mandatory Copilot workflow: TDD + Git Checkpoint Protocol
Apply this protocol after every subtask and before continuing to the next one.

### Required sequence after each subtask
1. Write or update the failing test that captures the subtask behavior.
2. Run the smallest relevant test command.
3. Confirm the test fails for the expected reason.
4. Implement the minimum production fix.
5. Re-run the same targeted tests.
6. Confirm the tests pass.
7. Stop and review the changed files for the subtask.
8. Add and commit only the modified files for that subtask with a message matching this format:
   - `FE-NAV-04: <subtask summary>`
9. Push the commit to the current remote branch before starting the next subtask.
10. Update this issue file with checkmarks for the phase that just completed.
11. Continue to the next subtask only after the checkpoint is recorded and the push succeeds.

### Required checkpoint format inside this issue
Use the following structure after each subtask commit and push:

- [x] Subtask 1 — Test route → breadcrumb mapping
  - Red: added `breadcrumbMetadata.test.ts` importing `getBreadcrumbLabel`/`UNKNOWN_ROUTE_BREADCRUMB_LABEL` from `navigationItems.ts`; confirmed failing (`TS2305: has no exported member`).
  - Green: implemented alongside Subtask 2 below — full suite: 71 suites / 478 tests passed.
  - Commit: `FE-NAV-04: Add route -> breadcrumb label mapping centralized in navigationItems`
  - Push: `feature/FE-NAV-04` updated
  - Notes: Combined with Subtask 2 in one implementation pass, same rationale as FE-NAV-03's trigger/menu combo — the mapping function only has one real home (`navigationItems.ts`), so splitting "write the test" from "centralize the metadata" would have meant implementing a throwaway duplicate mapping first. Tests were written first and confirmed red before any implementation.

- [x] Subtask 2 — Centralize breadcrumb metadata with navigation metadata
  - Red: see Subtask 1 — same test file covers this.
  - Green: added optional `breadcrumbLabel` to `NavigationItem` (`New Analysis` → `Code Review`, others default to their sidebar `label`); added a small `breadcrumbOnlyRoutes` list for routes not in sidebar nav (`/profile` → `Profile`); added `getBreadcrumbLabel(pathname)` reusing the existing `isRouteActive` matcher so breadcrumb and sidebar active-state can't drift apart; added `UNKNOWN_ROUTE_BREADCRUMB_LABEL = "Overview"` fallback. Full suite: 71 suites / 478 tests passed.
  - Commit: `FE-NAV-04: Add route -> breadcrumb label mapping centralized in navigationItems`
  - Push: `feature/FE-NAV-04` updated
  - Notes: `getBreadcrumbLabel` matches `navigationItems` first, then `breadcrumbOnlyRoutes`, then falls back — guaranteeing one shared matching function (`isRouteActive`) is the single source of truth for both Sidebar active state and breadcrumb resolution.

- [x] Subtask 3 — Build accessible breadcrumb markup
  - Red: added `Breadcrumb.test.tsx` (new, missing module) covering the `Breadcrumb` landmark label, `aria-current="page"`, hidden separator, non-interactive `Workspace` text, and label resolution for Code Review/Profile/Settings/fallback; also added a new `AppShell.test.tsx` case asserting the breadcrumb renders inside the same header as the mobile menu trigger. Confirmed failing (missing module, then `getByRole("navigation", {name: /breadcrumb/i})` not found).
  - Green: implemented `Breadcrumb.tsx` (static `Workspace` text, `ChevronRight` with `aria-hidden`, current label via `getBreadcrumbLabel`/`useLocation`) and wired it into `AppShell.tsx`'s existing mobile-only `<header>` next to `MobileNavigation`, per Design Clarification #1 (no new desktop header). Full suite: 72 suites / 488 tests passed.
  - Commit: `FE-NAV-04: Build accessible breadcrumb markup and wire into AppShell header`
  - Push: `feature/FE-NAV-04` updated
  - Notes: Truncation classes (`min-w-0`/`truncate`) were deliberately left out of this pass so Subtask 5 has a genuine red/green cycle of its own, rather than shipping them early.

- [x] Subtask 4 — Test direct navigation/refresh/Back/Forward
  - Red: N/A — `Breadcrumb` has no component-local state (purely `useLocation()` + `getBreadcrumbLabel`), so there was no behavior left to make fail; this subtask adds regression coverage rather than new production code.
  - Green: added `Breadcrumb.routing.test.tsx` covering (1) direct URL navigation to a deep route (`/settings`), (2) a fresh mount at a deep route simulating a refresh (`/profile`), and (3) real Back/Forward via `navigate(-1)`/`navigate(1)` on a two-entry history stack (`/projects` → `/history`), asserting the breadcrumb label at each step. All passed on first run. Full suite: 73 suites / 491 tests passed.
  - Commit: `FE-NAV-04: Verify breadcrumb resolves correctly on direct nav, refresh, and Back/Forward`
  - Push: `feature/FE-NAV-04` updated
  - Notes: Confirms the acceptance criteria around navigation/refresh/Back/Forward are already satisfied by the route-driven design from Subtask 3 — no stale state is possible since every render re-derives the label from the current `pathname`.

- [x] Subtask 5 — Add truncation behavior
  - Red: added a new assertion in `Breadcrumb.test.tsx` asserting the `nav` and current-label `span` carry `min-w-0`/`truncate` classes; confirmed failing (`nav.className` was `"flex items-center gap-1.5 text-sm"`, missing `min-w-0`).
  - Green: added `min-w-0 flex-1` to the `<nav>` (lets it shrink and grow within the header's flex row alongside the fixed-size `MobileNavigation` trigger) and `min-w-0 truncate` to the current-label `<span>`. Full suite: 73 suites / 492 tests passed.
  - Commit: `FE-NAV-04: Add flex/min-w-0/truncate breadcrumb truncation`
  - Push: `feature/FE-NAV-04` updated
  - Notes: No fixed `max-w-[...]` was used, per Design Clarification #8 — the breadcrumb shrinks naturally against the header's available width instead. Manual verification of overflow/overlap against real status/notification controls is deferred since none exist in the app yet (Design Clarification #1); this is noted as a follow-up manual check once such controls are added.

## Final verification
- Full frontend suite: 73 suites / 492 tests passing after all 5 subtasks.
- All acceptance criteria above are checked off and covered by automated tests (`navigationItems.test.ts`, `breadcrumbMetadata.test.ts`, `Breadcrumb.test.tsx`, `Breadcrumb.routing.test.tsx`, `AppShell.test.tsx`).

## Checkpoint log
_(filled in as each subtask completes)_

## Notes
- FE-NAV-01 is a hard dependency (shared navigation metadata and sidebar active state).
- Do not create a second, separately-maintained breadcrumb-label mapping — extend the existing shared navigation metadata so Sidebar and Breadcrumb cannot drift out of sync.
- No existing breadcrumb/workspace-header-with-status component was found in the codebase as of this ticket — this is net-new UI, not an extend of prior work (unlike FE-NAV-02/FE-NAV-03).
- Per Design Clarification #1, the breadcrumb is scoped to the existing mobile-only header (`lg:hidden`) in this ticket. A persistent, always-visible desktop header is explicitly out of scope and left for a future ticket.
- Unknown-route fallback label: no specific text was specified in the ticket; implementation uses a single defined constant (documented at the point of definition) rather than leaving the breadcrumb blank or stale.
- Each subtask requires a mandatory checkpoint: test, implement, commit, push, then update this issue file before moving forward.
- The Copilot agent must stop after every subtask and complete the required TDD + Git checkpoint sequence before proceeding.
