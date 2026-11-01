# FE-NAV-03 — Build Sidebar Account Menu

## Issue metadata
- Type: Story
- Priority: High
- Dependencies: FE-NAV-01, authenticated-user state
- Status: Not started

## Description / User Story
As a signed-in user, I want quick access to Profile, Settings and Log out.

## Findings: overlap with the `feature/full_stack` merge
`feature/full_stack` was merged into this branch (commit `a181515`) before this ticket was drafted, and it already delivered real authenticated-user state and a first-pass account summary. This ticket's scope needs to be read against what already exists rather than built from a blank slate:

- **Authenticated-user state — already implemented.** `src/components/auth/auth-context.tsx` exports `useAuth()` (`status`, `user`, `signOut`, etc.) backed by a real Supabase-driven `AuthProvider` (`src/components/auth/auth-provider.tsx`). This ticket's "authenticated-user state" dependency is satisfied; no new state/provider work is needed.
- **`AccountSummary.tsx` — already implemented, but as a flat row, not a menu.** `src/components/navigation/AccountSummary.tsx` already renders at the bottom of both `Sidebar.tsx` and `NavigationDrawer.tsx` (via `SidebarNavigationContent`) and already covers:
  - Compact circular avatar made of initials (`initialsOf`), display name, and email subtitle.
  - Display-name fallback logic: profile `full_name`/`name` → email local-part → `"Account"` (`displayName()` in `auth-context.tsx`).
  - Long-name truncation (`truncate` on both name and email, inside a `min-w-0 flex-1` container) without resizing the sidebar.
  - A signed-out state with a "Sign in" link, and a loading state.
  - A working **Sign out** action wired directly to the shared `signOut()` from `auth-context` (not duplicated logic).
  - Existing test coverage: `src/test/components/auth/account-summary.test.tsx` already covers the email-fallback name, profile full-name preference, sign-out call, and the signed-out sign-in link (4 tests).
- **What is genuinely still open for this ticket** (the real net-new scope):
  - There is no popover/menu primitive anywhere in the repo (no `AccountMenu.tsx`, no `UserAvatar.tsx`, no Radix `DropdownMenu`/`Popover` usage). `AccountSummary` renders sign-out as a bare icon button in the row itself — it does not expose a menu trigger with `Profile` / `Settings` / `Log out` items, and has no `aria-haspopup`/`aria-expanded` or arrow-key/Tab/Escape menu behavior.
  - `App.tsx` already has `settings` and `profile` routes, but **both still render `PlaceholderPage`** — they are not wired to real pages.
  - `src/components/settings/settings-page.tsx` (a real Settings page with a profile card and sign-out, plus its own test suite) was already built in `feature/full_stack`, but it is **not referenced anywhere** — `App.tsx`'s `settings` route still points at `PlaceholderPage`. Wiring the route to this existing component is in scope here; rebuilding its content is not.
  - There is no Profile page/component at all yet. This ticket needs to either wire `/profile` to a minimal real page or confirm scope with the team before building one from scratch.
- **Practical implication for the subtasks below:** "Build compact account summary" and "Test user-name/avatar fallback logic" are mostly already done — treat them as extend/verify work on the existing `AccountSummary.tsx` and its existing test file, not new components. The real new build is the menu trigger/popover (`AccountMenu.tsx`, optionally `UserAvatar.tsx` extracted from the existing avatar markup), its accessibility behavior, and wiring `Profile`/`Settings` navigation (including pointing the `settings` route at the already-built `SettingsPage`).

## Components
- `frontend/src/components/navigation/AccountMenu.tsx` (new)
- `frontend/src/components/navigation/UserAvatar.tsx` (new — extracted from existing avatar markup in `AccountSummary.tsx`)
- `frontend/src/components/navigation/AccountSummary.tsx` (exists — extend/refactor into the menu trigger, do not recreate)

## Design
At the bottom of the sidebar show:
- compact circular avatar/initials (no avatar-image support in this ticket)
- display name only (no workspace/account subtitle)
- chevron indicating open/closed state
- dark popover/menu using existing surface tokens

Actions, in order:
- Profile
- Settings
- Log out

## Design Clarifications (Approved Figma Reference)
These clarifications resolve the open questions above and supersede any conflicting detail earlier in this ticket.

### Reference designs
- [Desktop sidebar — Account closed.png](Desktop%20sidebar%20—%20Account%20closed.png) — 208px sidebar, account row pinned to the bottom, chevron pointing down.
- [Desktop sidebar — Account open.png](Desktop%20sidebar%20—%20Account%20open.png) — dropdown opens upward with an 8px gap; Profile/Settings/Log out with a divider before Log out; chevron flips up.
- [Mobile drawer — Account closed.png](Mobile%20drawer%20—%20Account%20closed.png) — 320px drawer, 390×844 viewport, account row above the bottom safe area.
- [Mobile drawer — Account open.png](Mobile%20drawer%20—%20Account%20open.png) — same menu/actions as desktop, 44px touch targets, menu stays inside the drawer above the account row.

1. Use Radix `DropdownMenu` for `AccountMenu`.
2. The entire account row is the menu trigger on both desktop and mobile — same component, same behavior in both places.
3. Closed trigger content: initials avatar, display name only, chevron indicating open/closed state. No workspace/account subtitle.
4. Do not add avatar-image support in this ticket. Keep the existing initials-based avatar behavior as-is.
5. Menu actions, in order: Profile, Settings, Log out.
6. Remove the existing standalone sign-out icon button from `AccountSummary`. Log out must only exist inside `AccountMenu` — no duplicate logout affordance.
7. Desktop behavior:
   - account row stays pinned to the bottom of the 208px sidebar
   - dropdown opens upward above the account row, ~8px gap between trigger and menu
   - menu width aligns with the account row/sidebar content width
   - opening the menu must not shift surrounding layout
8. Mobile behavior:
   - same `AccountMenu` actions and semantics as desktop
   - account row stays above the drawer bottom/safe area
   - menu opens upward and remains fully inside the drawer
   - menu items meet ~44px minimum touch-target height
9. Visual treatment:
   - dark elevated surface, thin border, medium rounded corners
   - restrained violet accent only on the active/open trigger state
   - subtle divider before Log out
   - Lucide icons for Profile, Settings, and Log out
   - no heavy glow or animation
10. Routing:
    - Profile navigates to `/profile`; use the existing placeholder until the dedicated Profile ticket is implemented
    - Settings navigates to `/settings`; wire to the existing `SettingsPage` since it is already implemented and ready
    - Log out invokes the shared logout flow (`signOut()` from `auth-context.tsx`)
11. Accessibility:
    - trigger exposes accessible name and expanded state
    - use `DropdownMenu`'s native arrow-key behavior
    - Escape closes the menu; focus returns to the trigger on close
    - menu items have accessible names

## Subtasks

### Subtask 1 — Test user-name/avatar fallback logic
- [ ] Verify existing coverage in `src/test/components/auth/account-summary.test.tsx` still holds after any markup changes (profile full-name, email-derived fallback, truncation).
- [ ] No avatar-image fallback case is needed — this ticket keeps initials-only avatar behavior (per Design Clarifications #4).

### Subtask 2 — Build compact account summary (trigger content)
- [ ] Confirm/extend the existing `AccountSummary.tsx` row to match the approved trigger content: initials avatar, display name only (no subtitle), chevron indicating open/closed state.
- [ ] Extract `UserAvatar.tsx` from the existing avatar/initials markup for reuse by the menu trigger.
- [ ] Remove the existing standalone sign-out icon button from this row (Design Clarifications #6).

### Subtask 3 — Build accessible menu trigger/popover
- [ ] Build `AccountMenu.tsx` using Radix `DropdownMenu`, with the entire account row as the trigger, shared identically by desktop sidebar and mobile drawer.
- [ ] Menu contains exactly Profile, Settings, Log out, in order, with Lucide icons and a divider before Log out.
- [ ] Desktop: dropdown opens upward with ~8px gap above the trigger, menu width aligned to the account row/sidebar content width.
- [ ] Mobile: dropdown opens upward, stays fully inside the drawer above the safe area, menu items meet ~44px minimum touch-target height.
- [ ] Visual treatment: dark elevated surface, thin border, medium rounded corners, restrained violet accent only on the open/active trigger state, no heavy glow or animation.
- [ ] Trigger exposes an accessible name and `aria-expanded` state; opening the menu must not shift surrounding layout.
- [ ] Arrow-key/Escape/focus-return behavior uses `DropdownMenu`'s native behavior.

### Subtask 4 — Wire Profile/Settings navigation
- [ ] Wire the `settings` route in `App.tsx` to the existing `src/components/settings/settings-page.tsx` instead of `PlaceholderPage`.
- [ ] Wire `Profile` menu item navigation to `/profile`, which continues to render the existing `PlaceholderPage` until the dedicated Profile ticket exists.

### Subtask 5 — Wire shared logout action
- [ ] `Log out` menu item calls the existing shared `signOut()` from `auth-context.tsx` — do not duplicate provider logic.
- [ ] Confirm no other logout affordance remains after removing the standalone icon button in Subtask 2.

## Acceptance Criteria
- [ ] User information comes from authenticated-user state.
- [ ] Avatar is initials-based (no avatar-image support required by this ticket).
- [ ] Missing display name falls back safely to email-derived display.
- [ ] Long names truncate without resizing the sidebar.
- [ ] Menu trigger exposes accessible name and expanded state.
- [ ] Profile and Settings navigate correctly (Settings to the real `SettingsPage`, Profile to the existing placeholder).
- [ ] Log out calls the shared auth flow rather than duplicating provider logic.
- [ ] Opening the menu does not shift surrounding layout.
- [ ] Arrow-key/Escape/focus-return behavior follows Radix `DropdownMenu`'s native behavior.
- [ ] Desktop and mobile match the approved open/closed states from the Figma reference.
- [ ] Account trigger remains bottom-pinned on both desktop and mobile.
- [ ] Dropdown opens upward without overflow, on both desktop and mobile (drawer safe-area respected).
- [ ] Mobile menu items meet ~44px minimum touch-target sizing.
- [ ] Open/active trigger state uses the restrained violet treatment, not a heavier highlight.
- [ ] No duplicate logout affordance remains (standalone sign-out icon button removed).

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
   - `FE-NAV-03: <subtask summary>`
9. Push the commit to the current remote branch before starting the next subtask.
10. Update this issue file with checkmarks for the phase that just completed.
11. Continue to the next subtask only after the checkpoint is recorded and the push succeeds.

### Required checkpoint format inside this issue
Use the following structure after each subtask commit and push:

- [x] Subtask 1 — Test user-name/avatar fallback logic
  - Red: N/A — no new test required; `src/test/components/auth/account-summary.test.tsx` already covers email-fallback name, profile full-name preference, sign-out call, and the signed-out sign-in link.
  - Green: verified after `npm install` (merge brought new deps) — full `account-summary` + `navigation` suites: 8 suites / 41 tests passed.
  - Commit: `FE-NAV-03: Verify fallback/truncation coverage inherited from feature/full_stack`
  - Push: remote branch updated before Subtask 2
  - Notes: No production or test code changed. Baseline confirmed green before starting the trigger/menu refactor.

- [ ] Subtask 2 — Build compact account summary (trigger content)
  - Red:
  - Green:
  - Commit:
  - Push:
  - Notes:

- [ ] Subtask 3 — Build accessible menu trigger/popover
  - Red:
  - Green:
  - Commit:
  - Push:
  - Notes:

- [ ] Subtask 4 — Wire Profile/Settings navigation
  - Red:
  - Green:
  - Commit:
  - Push:
  - Notes:

- [ ] Subtask 5 — Wire shared logout action
  - Red:
  - Green:
  - Commit:
  - Push:
  - Notes:

## Checkpoint log
_(filled in as each subtask completes)_

## Notes
- FE-NAV-01 and authenticated-user state are hard dependencies and are both already present on this branch.
- Do not duplicate `AccountSummary.tsx`'s existing fallback logic, truncation, or sign-out wiring — extend it.
- `settings-page.tsx` already exists from `feature/full_stack` and only needs to be wired into the router, not rebuilt.
- Each subtask requires a mandatory checkpoint: test, implement, commit, push, then update this issue file before moving forward.
- The Copilot agent must stop after every subtask and complete the required TDD + Git checkpoint sequence before proceeding.
