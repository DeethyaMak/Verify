import { BookOpen, FolderKanban, History, PlusCircle, Settings } from "lucide-react";

import { isRouteActive, navigationItems, primaryNavigationItems, secondaryNavigationItems } from "@/components/navigation/navigationItems";

/**
 * TDD tests for navigationItems (FE-NAV-01, subtask 1).
 * Written before implementation — expected to fail (red) until
 * navigationItems.ts exists.
 */
describe("navigationItems", () => {
    it("given the primary navigation group, when inspected, then it lists the four primary destinations in order with routes and icons", () => {
        expect(primaryNavigationItems).toEqual([
            expect.objectContaining({ label: "New Analysis", route: "/new-analysis", icon: PlusCircle }),
            expect.objectContaining({ label: "Projects", route: "/projects", icon: FolderKanban }),
            expect.objectContaining({ label: "History", route: "/history", icon: History }),
            expect.objectContaining({ label: "Documentation", route: "/documentation", icon: BookOpen }),
        ]);
    });

    it("given the secondary navigation group, when inspected, then it lists Settings with a route and icon", () => {
        expect(secondaryNavigationItems).toEqual([
            expect.objectContaining({ label: "Settings", route: "/settings", icon: Settings }),
        ]);
    });

    it("given navigationItems, when combined, then it concatenates primary and secondary groups", () => {
        expect(navigationItems).toEqual([...primaryNavigationItems, ...secondaryNavigationItems]);
    });
});

describe("isRouteActive", () => {
    it("given an exact pathname match, when checked, then it is active", () => {
        expect(isRouteActive("/projects", "/projects")).toBe(true);
    });

    it("given a nested child route, when checked, then the parent item is active", () => {
        expect(isRouteActive("/projects", "/projects/123")).toBe(true);
    });

    it("given an unrelated pathname, when checked, then it is not active", () => {
        expect(isRouteActive("/projects", "/history")).toBe(false);
    });

    it("given a pathname that merely shares a text prefix, when checked, then it is not active", () => {
        expect(isRouteActive("/projects", "/projects-archive")).toBe(false);
    });
});
