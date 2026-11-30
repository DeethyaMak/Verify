import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { FolderKanban } from "lucide-react";

import { SidebarNavItem } from "@/components/navigation/SidebarNavItem";
import type { NavigationItem } from "@/components/navigation/navigationItems";

/**
 * TDD tests for SidebarNavItem (FE-NAV-01, subtask 2).
 * Written before implementation — expected to fail (red) until
 * SidebarNavItem.tsx exists.
 */
const projectsItem: NavigationItem = { label: "Projects", route: "/projects", icon: FolderKanban };

function renderItem(isActive: boolean) {
    return render(
        <MemoryRouter>
            <SidebarNavItem item={projectsItem} isActive={isActive} />
        </MemoryRouter>
    );
}

describe("SidebarNavItem", () => {
    it("given an inactive item, when rendered, then it renders a link to the item's route without aria-current", () => {
        renderItem(false);

        const link = screen.getByRole("link", { name: /projects/i });
        expect(link).toHaveAttribute("href", "/projects");
        expect(link).not.toHaveAttribute("aria-current");
    });

    it("given an active item, when rendered, then it exposes aria-current=\"page\"", () => {
        renderItem(true);

        const link = screen.getByRole("link", { name: /projects/i });
        expect(link).toHaveAttribute("aria-current", "page");
    });

    it("given the item, when rendered, then it shows the icon and label", () => {
        renderItem(false);

        const link = screen.getByRole("link", { name: /projects/i });
        expect(link).toHaveTextContent("Projects");
        expect(link.querySelector("svg")).not.toBeNull();
    });

    it("given an active item (e.g. on a nested route), when rendered, then it still renders as active via the isActive prop", () => {
        // Active state is derived by the caller from current routing state
        // (e.g. isRouteActive("/projects", "/projects/123")), not recomputed
        // locally, so nested-route activation is covered by passing isActive.
        renderItem(true);

        const link = screen.getByRole("link", { name: /projects/i });
        expect(link).toHaveAttribute("aria-current", "page");
    });
});
