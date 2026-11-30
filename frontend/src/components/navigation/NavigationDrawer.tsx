import { Dialog } from "radix-ui";
import { X } from "lucide-react";

import { SidebarBrand } from "@/components/navigation/SidebarBrand";
import { SidebarNavigationContent } from "@/components/navigation/SidebarNavigationContent";

/**
 * Narrow-screen navigation drawer content (below the `lg` breakpoint,
 * FE-NAV-01 responsive clarifications). Must be rendered as a child of
 * an ancestor `Dialog.Root` (see `MobileNavigation`), which owns the
 * open state and pairs this content with its `Dialog.Trigger` — so
 * Radix can focus-trap, close on Escape/outside click, and return focus
 * to the exact trigger on close, rather than hand-rolled focus
 * management. Nav items, active-route matching, and account summary are
 * shared with the desktop `Sidebar` via `SidebarNavigationContent`, so
 * the two never drift apart.
 */
export function NavigationDrawer() {
    return (
        <Dialog.Portal>
            <Dialog.Overlay
                data-testid="navigation-drawer-overlay"
                className="fixed inset-0 z-40 bg-black/60 lg:hidden"
            />
            <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex h-full w-72 max-w-[85vw] flex-col justify-between overflow-y-auto border-r bg-sidebar px-3 py-5 outline-none lg:hidden">
                <Dialog.Title className="sr-only">Navigation menu</Dialog.Title>
                <Dialog.Description className="sr-only">
                    Primary and secondary links for navigating the application.
                </Dialog.Description>
                <SidebarNavigationContent
                    accountSummaryTestId="mobile-account-summary"
                    brand={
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
                    }
                />
            </Dialog.Content>
        </Dialog.Portal>
    );
}

