import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { useLocation } from "react-router-dom";

import { MobileNavigationTrigger } from "@/components/navigation/MobileNavigationTrigger";
import { NavigationDrawer } from "@/components/navigation/NavigationDrawer";

/**
 * Orchestrates the narrow-screen navigation trigger + drawer as a unit
 * (FE-NAV-01 responsive clarifications): owns the open/closed state via
 * a single `Dialog.Root` (so Radix can trap focus, close on Escape, and
 * return focus to the trigger on close), and additionally closes the
 * drawer whenever the route changes — covering nav-link selection and
 * browser back/forward — without any JS viewport detection. Visibility
 * of the trigger/drawer themselves is handled purely by Tailwind's
 * `lg:hidden` responsive classes.
 */
export function MobileNavigation() {
    const { pathname } = useLocation();
    const [open, setOpen] = useState(false);

    useEffect(() => {
        setOpen(false);
    }, [pathname]);

    return (
        <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger asChild>
                <MobileNavigationTrigger />
            </Dialog.Trigger>
            <NavigationDrawer />
        </Dialog.Root>
    );
}
