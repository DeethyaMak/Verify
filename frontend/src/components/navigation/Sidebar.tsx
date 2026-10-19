import { SidebarBrand } from "@/components/navigation/SidebarBrand";
import { SidebarNavigationContent } from "@/components/navigation/SidebarNavigationContent";

/**
 * Persistent application sidebar (FE-NAV-01). Hidden below the `lg`
 * breakpoint (narrow screens use `MobileNavigation`'s drawer instead,
 * via Tailwind responsive classes only — no JS viewport detection).
 * ~208px wide, full viewport height, from `lg` upward; padding tightens
 * slightly between `lg` and `xl` but labels and width stay unchanged.
 * Nav items, active-route matching, and account summary are shared with
 * `NavigationDrawer` via `SidebarNavigationContent` so the two surfaces
 * can't drift apart.
 */
export function Sidebar() {
    return (
        <nav
            aria-label="Primary navigation"
            className="hidden h-screen w-52 shrink-0 flex-col justify-between border-r bg-sidebar px-2 py-4 lg:flex xl:px-3 xl:py-5"
        >
            <SidebarNavigationContent brand={<SidebarBrand />} />
        </nav>
    );
}
