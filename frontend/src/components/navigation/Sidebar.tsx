import { useLocation } from "react-router-dom";

import {
    isRouteActive,
    primaryNavigationItems,
    secondaryNavigationItems,
} from "@/components/navigation/navigationItems";
import { SidebarBrand } from "@/components/navigation/SidebarBrand";
import { SidebarNavItem } from "@/components/navigation/SidebarNavItem";

/**
 * Temporary presentation-only account summary data. Auth does not exist
 * yet; this is static reference data (docs/issues/Code Snippet.png) until
 * a later account/auth ticket wires up a real signed-in user and any
 * dropdown/menu behavior.
 */
const PLACEHOLDER_ACCOUNT = {
    initials: "AK",
    name: "Alex Kim",
    subtitle: "Developer workspace",
};

/**
 * Persistent application sidebar (FE-NAV-01). Desktop-only, ~208px wide,
 * full viewport height. Active state is derived from current routing
 * state (useLocation + isRouteActive), not local selected-item state.
 */
export function Sidebar() {
    const { pathname } = useLocation();

    return (
        <nav
            aria-label="Primary navigation"
            className="flex h-screen w-52 shrink-0 flex-col justify-between border-r bg-sidebar px-3 py-5"
        >
            <div className="flex flex-col gap-6">
                <SidebarBrand />
                <div className="flex flex-col gap-1">
                    {primaryNavigationItems.map((item) => (
                        <SidebarNavItem key={item.route} item={item} isActive={isRouteActive(item.route, pathname)} />
                    ))}
                </div>
            </div>

            <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1 border-t pt-3">
                    {secondaryNavigationItems.map((item) => (
                        <SidebarNavItem key={item.route} item={item} isActive={isRouteActive(item.route, pathname)} />
                    ))}
                </div>
                <div
                    data-testid="sidebar-account-summary"
                    className="flex items-center gap-2.5 border-t px-1 pt-3"
                >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand/20 text-xs font-medium text-brand-soft">
                        {PLACEHOLDER_ACCOUNT.initials}
                    </span>
                    <span className="flex flex-col leading-tight">
                        <span className="text-sm font-medium text-foreground">{PLACEHOLDER_ACCOUNT.name}</span>
                        <span className="text-xs text-subtle">{PLACEHOLDER_ACCOUNT.subtitle}</span>
                    </span>
                </div>
            </div>
        </nav>
    );
}
