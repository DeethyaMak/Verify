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
- [ ] Write tests asserting each route maps to the correct breadcrumb label, including File Upload and Code Snippet both resolving to `Code Review`.
- [ ] Cover Profile and Settings labels.
- [ ] Cover an unknown/unmatched route resolving to a defined fallback (not stale/blank state).

### Subtask 2 — Centralize breadcrumb metadata with navigation metadata
- [ ] Extend the existing shared navigation metadata (`navigationItems.ts` or a colocated module) with breadcrumb labels per route, rather than introducing a second, separately-maintained mapping.
- [ ] Ensure `Sidebar`/`SidebarNavItem` active-state logic and the breadcrumb consume the same metadata source.

### Subtask 3 — Build accessible breadcrumb markup
- [ ] Render `Workspace` as muted parent text, a Lucide `ChevronRight` separator, and the current section as primary text — no pill/card wrapper.
- [ ] Use a labeled breadcrumb landmark (`nav aria-label="Breadcrumb"`).
- [ ] Mark the current section with `aria-current="page"`.
- [ ] Hide separators from assistive technology (e.g. `aria-hidden="true"` on the `ChevronRight`).
- [ ] Leave system-status and notification controls in the header untouched.

### Subtask 4 — Test direct navigation/refresh/Back/Forward
- [ ] Assert the breadcrumb updates correctly on direct URL navigation.
- [ ] Assert the breadcrumb updates correctly on refresh (initial mount at a deep route).
- [ ] Assert the breadcrumb updates correctly on browser Back and Forward navigation.

### Subtask 5 — Add truncation behavior
- [ ] Add truncation so long labels do not wrap/overlap the system-status or notification controls.
- [ ] Add a regression test asserting the truncation class contract on the current-section text.

## Acceptance Criteria
- [ ] Breadcrumb derives entirely from current route (no component-local/stale state).
- [ ] File Upload and Code Snippet both show `Code Review`.
- [ ] Profile and Settings show correct labels.
- [ ] Browser Back and Forward update the breadcrumb.
- [ ] Direct URL navigation and refresh produce the correct label.
- [ ] Unknown routes display a defined fallback, not stale state.
- [ ] Breadcrumb landmark is labeled `Breadcrumb`.
- [ ] Current element uses `aria-current="page"`.
- [ ] Separators are hidden from assistive technology.
- [ ] Long labels do not overlap status/notification controls.
- [ ] Sidebar active state and breadcrumb consume the same route metadata.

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

- [ ] Subtask 1 — Test route → breadcrumb mapping
  - Red:
  - Green:
  - Commit:
  - Push:
  - Notes:

- [ ] Subtask 2 — Centralize breadcrumb metadata with navigation metadata
  - Red:
  - Green:
  - Commit:
  - Push:
  - Notes:

- [ ] Subtask 3 — Build accessible breadcrumb markup
  - Red:
  - Green:
  - Commit:
  - Push:
  - Notes:

- [ ] Subtask 4 — Test direct navigation/refresh/Back/Forward
  - Red:
  - Green:
  - Commit:
  - Push:
  - Notes:

- [ ] Subtask 5 — Add truncation behavior
  - Red:
  - Green:
  - Commit:
  - Push:
  - Notes:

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
