import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { Breadcrumb } from "@/components/navigation/Breadcrumb";
import { UNKNOWN_ROUTE_BREADCRUMB_LABEL } from "@/components/navigation/navigationItems";

/**
 * TDD tests for the workspace header breadcrumb markup (FE-NAV-04,
 * subtask 3). Written before implementation — expected to fail (red)
 * until Breadcrumb.tsx exists.
 */
function renderBreadcrumb(pathname: string) {
    return render(
        <MemoryRouter initialEntries={[pathname]}>
            <Breadcrumb />
        </MemoryRouter>
    );
}

describe("Breadcrumb", () => {
    it("given /projects, when rendered, then it shows Workspace and the current section label", () => {
        renderBreadcrumb("/projects");

        const nav = screen.getByRole("navigation", { name: /breadcrumb/i });
        expect(nav).toHaveTextContent("Workspace");
        expect(nav).toHaveTextContent("Projects");
    });

    it("given the breadcrumb, when rendered, then the landmark is labeled Breadcrumb", () => {
        renderBreadcrumb("/history");

        expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument();
    });

    it("given the breadcrumb, when rendered, then the current section is marked aria-current=page", () => {
        renderBreadcrumb("/history");

        expect(screen.getByText("History")).toHaveAttribute("aria-current", "page");
    });

    it("given the breadcrumb, when rendered, then Workspace is plain non-interactive text, not a link", () => {
        renderBreadcrumb("/history");

        expect(screen.queryByRole("link", { name: "Workspace" })).not.toBeInTheDocument();
        expect(screen.getByText("Workspace").tagName).not.toBe("A");
    });

    it("given the breadcrumb, when rendered, then the separator icon is hidden from assistive technology", () => {
        const { container } = renderBreadcrumb("/history");

        const separator = container.querySelector("svg");
        expect(separator).not.toBeNull();
        expect(separator).toHaveAttribute("aria-hidden", "true");
    });

    it("given /new-analysis, when rendered, then it shows Code Review, not the sidebar label New Analysis", () => {
        renderBreadcrumb("/new-analysis");

        expect(screen.getByText("Code Review")).toBeInTheDocument();
        expect(screen.queryByText("New Analysis")).not.toBeInTheDocument();
    });

    it("given /profile, when rendered, then it shows Profile even though Profile is not a sidebar nav item", () => {
        renderBreadcrumb("/profile");

        expect(screen.getByText("Profile")).toBeInTheDocument();
    });

    it("given /settings, when rendered, then it shows Settings", () => {
        renderBreadcrumb("/settings");

        expect(screen.getByText("Settings")).toBeInTheDocument();
    });

    it("given an unknown route, when rendered, then it shows the defined fallback label instead of blank/stale content", () => {
        renderBreadcrumb("/does-not-exist");

        expect(screen.getByText(UNKNOWN_ROUTE_BREADCRUMB_LABEL)).toBeInTheDocument();
    });

    it("given the breadcrumb, when rendered, then it uses flexible shrink/truncate classes instead of a fixed width (FE-NAV-04 subtask 5)", () => {
        renderBreadcrumb("/history");

        const nav = screen.getByRole("navigation", { name: /breadcrumb/i });
        expect(nav.className).toMatch(/(?:^|\s)min-w-0(?:\s|$)/);

        const current = screen.getByText("History");
        expect(current.className).toMatch(/(?:^|\s)min-w-0(?:\s|$)/);
        expect(current.className).toMatch(/(?:^|\s)truncate(?:\s|$)/);
        expect(current.className).not.toMatch(/max-w-\[\d/);
    });
});
