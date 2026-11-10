import { ChevronRight } from "lucide-react";
import { useLocation } from "react-router-dom";

import { getBreadcrumbLabel } from "@/components/navigation/navigationItems";

/**
 * Workspace header breadcrumb (FE-NAV-04). Renders "Workspace" as a
 * static, non-interactive parent segment, a Lucide `ChevronRight`
 * separator (hidden from assistive technology), and the current
 * section's label derived entirely from the current route via
 * `getBreadcrumbLabel`/`useLocation` — no component-local state, so
 * direct navigation, refresh, and browser Back/Forward all resolve the
 * correct label on every render.
 */
export function Breadcrumb() {
    const { pathname } = useLocation();
    const currentLabel = getBreadcrumbLabel(pathname);

    return (
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
            <span className="shrink-0 text-muted-foreground">Workspace</span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span aria-current="page" className="min-w-0 truncate font-medium text-foreground">
                {currentLabel}
            </span>
        </nav>
    );
}
