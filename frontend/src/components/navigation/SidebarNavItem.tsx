import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";
import type { NavigationItem } from "@/components/navigation/navigationItems";

export interface SidebarNavItemProps {
    /** Navigation item metadata (label, route, icon) to render. */
    item: NavigationItem;
    /** Whether this item's route matches the current routing state. */
    isActive: boolean;
}

/**
 * A single sidebar navigation link. Active state is derived by the caller
 * from current routing state (see `isRouteActive` in navigationItems.ts)
 * and passed in as `isActive`, rather than tracked as local selected-item
 * state.
 */
export function SidebarNavItem({ item, isActive }: SidebarNavItemProps) {
    const Icon = item.icon;

    return (
        <Link
            to={item.route}
            aria-current={isActive ? "page" : undefined}
            className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                "outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                    ? "bg-brand/15 text-brand-soft"
                    : "text-subtle hover:bg-surface-raised hover:text-foreground"
            )}
        >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
        </Link>
    );
}
