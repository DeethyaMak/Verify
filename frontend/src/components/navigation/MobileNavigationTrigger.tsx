import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Menu } from "lucide-react";

import { cn } from "@/lib/utils";

export type MobileNavigationTriggerProps = ButtonHTMLAttributes<HTMLButtonElement>;

/**
 * Compact menu trigger shown in the application header/page chrome below
 * the `lg` breakpoint, where the persistent `Sidebar` is hidden. Rendered
 * via `Dialog.Trigger asChild` (see `MobileNavigation`), which injects
 * `aria-expanded`, `aria-controls`, `aria-haspopup`, and the click
 * handler that opens the `NavigationDrawer` — and registers this exact
 * node as the element Radix returns focus to on close. This component
 * only owns presentation, so it forwards its ref and spreads incoming
 * props onto the underlying button.
 */
export const MobileNavigationTrigger = forwardRef<HTMLButtonElement, MobileNavigationTriggerProps>(
    function MobileNavigationTrigger({ className, ...props }, ref) {
        return (
            <button
                type="button"
                aria-label="Open navigation menu"
                className={cn(
                    "inline-flex size-9 shrink-0 items-center justify-center rounded-md text-foreground outline-none transition-colors hover:bg-surface-raised focus-visible:ring-2 focus-visible:ring-ring",
                    className
                )}
                ref={ref}
                {...props}
            >
                <Menu className="size-5" aria-hidden="true" />
            </button>
        );
    }
);
