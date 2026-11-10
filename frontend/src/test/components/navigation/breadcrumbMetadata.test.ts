import { getBreadcrumbLabel, UNKNOWN_ROUTE_BREADCRUMB_LABEL } from "@/components/navigation/navigationItems";

/**
 * TDD tests for route -> breadcrumb label mapping (FE-NAV-04, subtask 1).
 * Written before implementation — expected to fail (red) until
 * `getBreadcrumbLabel` exists in navigationItems.ts.
 */
describe("getBreadcrumbLabel", () => {
    it("given /new-analysis, when resolved, then it shows Code Review (not the sidebar label New Analysis)", () => {
        expect(getBreadcrumbLabel("/new-analysis")).toBe("Code Review");
    });

    it("given /projects, when resolved, then it shows Projects", () => {
        expect(getBreadcrumbLabel("/projects")).toBe("Projects");
    });

    it("given /history, when resolved, then it shows History", () => {
        expect(getBreadcrumbLabel("/history")).toBe("History");
    });

    it("given /documentation, when resolved, then it shows Documentation", () => {
        expect(getBreadcrumbLabel("/documentation")).toBe("Documentation");
    });

    it("given /settings, when resolved, then it shows Settings", () => {
        expect(getBreadcrumbLabel("/settings")).toBe("Settings");
    });

    it("given /profile, when resolved, then it shows Profile (even though Profile is not a sidebar nav item)", () => {
        expect(getBreadcrumbLabel("/profile")).toBe("Profile");
    });

    it("given a nested child route of a known section, when resolved, then it still shows the parent section's label", () => {
        expect(getBreadcrumbLabel("/projects/123")).toBe("Projects");
    });

    it("given an unknown route, when resolved, then it shows the defined fallback label, not a blank/stale value", () => {
        expect(getBreadcrumbLabel("/does-not-exist")).toBe(UNKNOWN_ROUTE_BREADCRUMB_LABEL);
        expect(UNKNOWN_ROUTE_BREADCRUMB_LABEL).toEqual(expect.any(String));
        expect(UNKNOWN_ROUTE_BREADCRUMB_LABEL.length).toBeGreaterThan(0);
    });

    it("given a pathname that merely shares a text prefix with a known route, when resolved, then it does not falsely match (reuses isRouteActive semantics)", () => {
        expect(getBreadcrumbLabel("/projects-archive")).toBe(UNKNOWN_ROUTE_BREADCRUMB_LABEL);
    });
});
