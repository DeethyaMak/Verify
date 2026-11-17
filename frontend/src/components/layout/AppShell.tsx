import { Outlet } from "react-router-dom";

import { Sidebar } from "@/components/navigation/Sidebar";
import { MobileNavigation } from "@/components/navigation/MobileNavigation";
import { Breadcrumb } from "@/components/navigation/Breadcrumb";
import { WorkspaceHeader } from "@/components/layout/WorkspaceHeader";

/**
 * Persistent application shell (FE-NAV-01). Renders the persistent
 * `Sidebar` from `lg` upward beside routed content via `<Outlet />`, so
 * content never overlaps the sidebar (flex row, sidebar has a fixed
 * width, content takes the remaining space and scrolls independently).
 *
 * Below `lg` (responsive clarifications), the sidebar is hidden (via
 * Tailwind classes on `Sidebar` itself) and a narrow-screen header shows
 * a compact menu trigger that opens `MobileNavigation`'s drawer — same
 * `navigationItems` data and active-route matching as the sidebar, just
 * a different presentation driven purely by CSS breakpoints. The same
 * header also renders the workspace `Breadcrumb` (FE-NAV-04) for the
 * current route.
 *
 * At `lg` and up, the persistent `WorkspaceHeader` (FE-NAV-05) renders
 * instead, above `<main>` and to the right of `Sidebar`. Both headers are
 * always in the DOM; Tailwind's `lg:hidden` / `hidden lg:flex` classes
 * ensure only one is ever visible at a given breakpoint (same pattern as
 * `Sidebar` vs `MobileNavigation`). The content wrapper uses `min-w-0` so
 * wide children can't push the layout beyond the viewport and create
 * horizontal overflow.
 */
export function AppShell() {
    return (
        <div className="flex h-screen w-full overflow-hidden">
            <Sidebar />
            <div className="flex h-full min-w-0 flex-1 flex-col">
                <header className="flex items-center gap-3 border-b bg-sidebar px-4 py-3 lg:hidden">
                    <MobileNavigation />
                    <Breadcrumb />
                </header>
                <WorkspaceHeader />
                <main className="min-w-0 flex-1 overflow-y-auto">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
