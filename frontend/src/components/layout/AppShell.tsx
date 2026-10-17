import { Outlet } from "react-router-dom";

import { Sidebar } from "@/components/navigation/Sidebar";

/**
 * Persistent application shell (FE-NAV-01). Renders the sidebar alongside
 * the active route's content via <Outlet />, so the content area never
 * overlaps the sidebar (flex row, sidebar has a fixed width, content takes
 * the remaining space and scrolls independently).
 */
export function AppShell() {
    return (
        <div className="flex h-screen w-full overflow-hidden">
            <Sidebar />
            <main className="h-full flex-1 overflow-y-auto">
                <Outlet />
            </main>
        </div>
    );
}
