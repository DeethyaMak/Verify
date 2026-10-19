import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";

import {
    isRouteActive,
    primaryNavigationItems,
    secondaryNavigationItems,
} from "@/components/navigation/navigationItems";
import { SidebarNavItem } from "@/components/navigation/SidebarNavItem";
import { AccountSummary } from "@/components/navigation/AccountSummary";

export interface SidebarNavigationContentProps {
    /**
     * Brand/header region rendered above the primary nav items. A render
     * prop rather than a fixed `SidebarBrand` because the mobile drawer
     * also needs a close button alongside the brand mark.
     */
    brand: ReactNode;
    /** Test id forwarded to `AccountSummary`. Defaults to the desktop sidebar's id. */
    accountSummaryTestId?: string;
}

/**
 * Shared primary/secondary navigation item lists + account summary,
 * consumed by both the desktop `Sidebar` and the mobile `NavigationDrawer`
 * (FE-NAV-01 PR review follow-up) so the two surfaces can never
 * structurally drift apart. Both already shared the underlying
 * `navigationItems` data and `isRouteActive` matching; this extracts the
 * markup that consumes them too.
 */
export function SidebarNavigationContent({ brand, accountSummaryTestId }: SidebarNavigationContentProps) {
    const { pathname } = useLocation();

    return (
        <>
            <div className="flex flex-col gap-6">
                {brand}
                <div className="flex flex-col gap-1">
                    {primaryNavigationItems.map((item) => (
                        <SidebarNavItem key={item.route} item={item} isActive={isRouteActive(item.route, pathname)} />
                    ))}
                </div>
            </div>

            <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                    {secondaryNavigationItems.map((item) => (
                        <SidebarNavItem key={item.route} item={item} isActive={isRouteActive(item.route, pathname)} />
                    ))}
                </div>
                <AccountSummary data-testid={accountSummaryTestId} className="border-t px-1 pt-3" />
            </div>
        </>
    );
}
