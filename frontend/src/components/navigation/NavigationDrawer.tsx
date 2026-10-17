import { Dialog } from "radix-ui";
import { X } from "lucide-react";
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
 * Narrow-screen navigation drawer content (below the `lg` breakpoint,
 * FE-NAV-01 responsive clarifications). Must be rendered as a child of
 * an ancestor `Dialog.Root` (see `MobileNavigation`), which owns the
 * open state and pairs this content with its `Dialog.Trigger` — so
 * Radix can focus-trap, close on Escape/outside click, and return focus
 * to the exact trigger on close, rather than hand-rolled focus
 * management. Consumes the same `navigationItems` data and
 * `isRouteActive` matching as the desktop `Sidebar`, so the two never
 * drift apart.
 */
export function NavigationDrawer() {
    const { pathname } = useLocation();

    return (
        <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 lg:hidden" />
            <Dialog.Content
                aria-describedby={undefined}
                className="fixed inset-y-0 left-0 z-50 flex h-full w-72 max-w-[85vw] flex-col justify-between overflow-y-auto border-r bg-sidebar px-3 py-5 outline-none lg:hidden"
            >
                <Dialog.Title className="sr-only">Navigation menu</Dialog.Title>
                <div className="flex flex-col gap-6">
                    <div className="flex items-center justify-between gap-2">
                        <SidebarBrand />
                        <Dialog.Close asChild>
                            <button
                                type="button"
                                aria-label="Close navigation menu"
                                className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-subtle outline-none transition-colors hover:bg-surface-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <X className="size-4" aria-hidden="true" />
                            </button>
                        </Dialog.Close>
                    </div>
                    <div className="flex flex-col gap-1">
                        {primaryNavigationItems.map((item) => (
                            <SidebarNavItem
                                key={item.route}
                                item={item}
                                isActive={isRouteActive(item.route, pathname)}
                            />
                        ))}
                    </div>
                </div>

                <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                        {secondaryNavigationItems.map((item) => (
                            <SidebarNavItem
                                key={item.route}
                                item={item}
                                isActive={isRouteActive(item.route, pathname)}
                            />
                        ))}
                    </div>
                    <AccountSummary data-testid="mobile-account-summary" className="border-t px-1 pt-3" />
                </div>
            </Dialog.Content>
        </Dialog.Portal>
    );
}
