import { BookOpen, FolderKanban, History, PlusCircle, Settings, type LucideIcon } from "lucide-react";

export interface NavigationItem {
    /** Visible label rendered next to the icon. */
    label: string;
    /** Route path this item links to. */
    route: string;
    /** Lucide icon component rendered before the label. */
    icon: LucideIcon;
}

/** Primary application destinations, rendered at the top of the sidebar. */
export const primaryNavigationItems: NavigationItem[] = [
    { label: "New Analysis", route: "/new-analysis", icon: PlusCircle },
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
