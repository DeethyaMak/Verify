import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { Sidebar } from "@/components/navigation/Sidebar";
import { signedIn, WithAuth } from "@/test/helpers/auth";

/**
 * TDD tests for Sidebar (FE-NAV-01, subtask 3).
 * Written before implementation — expected to fail (red) until
 * Sidebar.tsx exists.
 */
function renderAt(pathname: string) {
    return render(
        <MemoryRouter initialEntries={[pathname]}>
            <WithAuth value={signedIn()}>
                <Sidebar />
            </WithAuth>
        </MemoryRouter>
    );
}

describe("Sidebar", () => {
    it("given the sidebar, when rendered, then it exposes a primary navigation landmark", () => {
        renderAt("/new-analysis");

        expect(screen.getByRole("navigation", { name: /primary/i })).toBeInTheDocument();
    });

    it("given the sidebar, when rendered, then it shows the brand mark", () => {
        renderAt("/new-analysis");

        expect(screen.getByText("VERIFY")).toBeInTheDocument();
        expect(screen.getByText("CODE INTELLIGENCE")).toBeInTheDocument();
    });

    it("given the sidebar, when rendered, then it shows all primary and secondary destinations as links", () => {
        renderAt("/new-analysis");

        for (const label of ["New Analysis", "Projects", "History", "Documentation", "Settings"]) {
            expect(screen.getByRole("link", { name: new RegExp(label, "i") })).toBeInTheDocument();
        }
    });

    it("given the current route is /new-analysis, when rendered, then only New Analysis is active", () => {
        renderAt("/new-analysis");

        expect(screen.getByRole("link", { name: /new analysis/i })).toHaveAttribute("aria-current", "page");
        expect(screen.getByRole("link", { name: /^projects$/i })).not.toHaveAttribute("aria-current");
    });

    it("given a nested project route, when rendered, then the Projects parent item is active", () => {
        renderAt("/projects/123");

        expect(screen.getByRole("link", { name: /^projects$/i })).toHaveAttribute("aria-current", "page");
    });

    it("given a signed-in user, when rendered, then the sidebar shows their name and email with a sign-out control", () => {
        renderAt("/new-analysis");

        const summary = screen.getByTestId("sidebar-account-summary");
        expect(summary).toHaveTextContent("alex");
        expect(summary).toHaveTextContent("alex@example.com");
        expect(screen.getByRole("button", { name: /sign out/i })).toBeInTheDocument();
    });

    it("given the sidebar, when rendered, then it is hidden below lg and persistent from lg upward (responsive class contract)", () => {
        renderAt("/new-analysis");

        const nav = screen.getByRole("navigation", { name: /primary/i });
        expect(nav.className).toMatch(/(?:^|\s)hidden(?:\s|$)/);
        expect(nav.className).toMatch(/(?:^|\s)lg:flex(?:\s|$)/);
    });
});
