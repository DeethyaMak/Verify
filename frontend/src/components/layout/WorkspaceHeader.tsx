import { Breadcrumb } from "@/components/navigation/Breadcrumb";

/**
 * Persistent desktop workspace header (FE-NAV-05). Hosts the route-driven
 * `Breadcrumb` (FE-NAV-04) above page content on desktop. Shown only at
 * `lg` and up via `hidden lg:flex`, matching the `Sidebar`/mobile-header
 * breakpoint contract in `AppShell` (FE-NAV-01/FE-NAV-04) — the existing
 * mobile-only header remains the `lg:hidden` counterpart, so the two
 * never render visibly at the same time.
 */
export function WorkspaceHeader() {
    return (
        <header
            data-testid="workspace-header"
            className="hidden h-16 shrink-0 items-center border-b bg-sidebar px-6 lg:flex"
        >
            <Breadcrumb />
        </header>
    );
}
