import { useLocation } from "react-router-dom";

import {
    isRouteActive,
    primaryNavigationItems,
    secondaryNavigationItems,
} from "@/components/navigation/navigationItems";
import { SidebarBrand } from "@/components/navigation/SidebarBrand";
import { SidebarNavItem } from "@/components/navigation/SidebarNavItem";
import { AccountSummary } from "@/components/navigation/AccountSummary";

/**
 * Persistent application sidebar (FE-NAV-01). Hidden below the `lg`
 * breakpoint (narrow screens use `MobileNavigation`'s drawer instead,
 * via Tailwind responsive classes only — no JS viewport detection).
 * ~208px wide, full viewport height, from `lg` upward; padding tightens
 * slightly between `lg` and `xl` but labels and width stay unchanged.
 * Active state is derived from current routing state (useLocation +
 * isRouteActive), not local selected-item state.
 */
export function Sidebar() {
    const { pathname } = useLocation();

    return (
        <nav
            aria-label="Primary navigation"
            className="hidden h-screen w-52 shrink-0 flex-col justify-between border-r bg-sidebar px-2 py-4 lg:flex xl:px-3 xl:py-5"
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
                <div className="flex flex-col gap-1">
                    {secondaryNavigationItems.map((item) => (
                        <SidebarNavItem key={item.route} item={item} isActive={isRouteActive(item.route, pathname)} />
                    ))}
                </div>
                <AccountSummary className="border-t px-1 pt-3" />
            </div>
        </nav>
    );
}