import { BookOpen, FolderKanban, History, PlusCircle, Settings, type LucideIcon } from "lucide-react";

export interface NavigationItem {
    /** Visible label rendered next to the icon in the sidebar. */
    label: string;
    /**
     * Label shown in the workspace header breadcrumb (FE-NAV-04) for this
     * route, when it differs from the sidebar `label`. Defaults to `label`
     * when omitted (see `getBreadcrumbLabel`).
     */
    breadcrumbLabel?: string;
    /** Route path this item links to. */
    route: string;
    /** Lucide icon component rendered before the label. */
    icon: LucideIcon;
}

/** Primary application destinations, rendered at the top of the sidebar. */
export const primaryNavigationItems: NavigationItem[] = [
    { label: "New Analysis", breadcrumbLabel: "Code Review", route: "/new-analysis", icon: PlusCircle },
    { label: "Projects", route: "/projects", icon: FolderKanban },
    { label: "History", route: "/history", icon: History },
    { label: "Documentation", route: "/documentation", icon: BookOpen },
];

/** Secondary destinations, rendered in the bottom group of the sidebar. */
export const secondaryNavigationItems: NavigationItem[] = [
    { label: "Settings", route: "/settings", icon: Settings },
];

/** All navigation destinations, primary group followed by the secondary group. */
export const navigationItems: NavigationItem[] = [...primaryNavigationItems, ...secondaryNavigationItems];

/**
 * Routes that need a breadcrumb label (FE-NAV-04) but are not sidebar nav
 * destinations, so they don't belong in `navigationItems` (which drives
 * `Sidebar`/`NavigationDrawer` rendering). Profile is reached via the
 * account menu, not a sidebar link, but still needs a breadcrumb label.
 * `breadcrumbLabel` is required here (unlike on `NavigationItem`) since
 * resolving a breadcrumb label is this list's only purpose.
 */
const breadcrumbOnlyRoutes: Array<{ route: string; breadcrumbLabel: string }> = [
    { route: "/profile", breadcrumbLabel: "Profile" },
];

/**
 * Fallback breadcrumb label for a route with no matching metadata (e.g. a
 * future route added without updating this file). Ensures the breadcrumb
 * always shows a defined value instead of a blank or stale label.
 */
export const UNKNOWN_ROUTE_BREADCRUMB_LABEL = "Overview";

/**
 * Resolves the workspace header breadcrumb label for a pathname, reusing
 * `isRouteActive` so the breadcrumb and the sidebar's active-route
 * matching can never drift apart. Checks sidebar nav items first, then
 * breadcrumb-only routes, then falls back to `UNKNOWN_ROUTE_BREADCRUMB_LABEL`.
 */
export function getBreadcrumbLabel(pathname: string): string {
    const navItem = navigationItems.find((item) => isRouteActive(item.route, pathname));
    if (navItem) {
        return navItem.breadcrumbLabel ?? navItem.label;
    }

    const breadcrumbOnlyItem = breadcrumbOnlyRoutes.find((item) => isRouteActive(item.route, pathname));
    if (breadcrumbOnlyItem) {
        return breadcrumbOnlyItem.breadcrumbLabel;
    }

    return UNKNOWN_ROUTE_BREADCRUMB_LABEL;
}

/**
 * Determines whether a navigation item's route should be treated as active
 * for a given pathname. Matches exactly, or when the pathname is a nested
 * child of the route (e.g. "/projects" matches "/projects/123"). Does not
 * match on a bare text prefix (e.g. "/projects" does not match
 * "/projects-archive"), so future nested product routes can reuse this
 * without rewriting SidebarNavItem.
 */
export function isRouteActive(route: string, pathname: string): boolean {
    return pathname === route || pathname.startsWith(`${route}/`);
}
