import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import App from "@/App";

/**
 * TDD tests for application routing (FE-NAV-01, subtask 4).
 * Written before implementation — expected to fail (red) until App.tsx
 * wires up the router, AppShell, and placeholder routes.
 */
describe("App routing", () => {
    it("given the root path, when rendered, then it redirects to /new-analysis and renders NewAnalysisPage", () => {
        render(
            <MemoryRouter initialEntries={["/"]}>
                <App />
            </MemoryRouter>
        );

        expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
    });

    it("given /new-analysis, when rendered, then it renders NewAnalysisPage", () => {
        render(
            <MemoryRouter initialEntries={["/new-analysis"]}>
                <App />
            </MemoryRouter>
        );

        expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
    });

    it.each(["/projects", "/history", "/documentation", "/settings", "/profile"])(
        "given %s, when rendered, then it renders a placeholder page without throwing",
        (path) => {
            expect(() =>
                render(
                    <MemoryRouter initialEntries={[path]}>
                        <App />
                    </MemoryRouter>
                )
            ).not.toThrow();
        }
    );

    it("given /projects, when rendered, then the sidebar marks Projects as the active route", () => {
        render(
            <MemoryRouter initialEntries={["/projects"]}>
                <App />
            </MemoryRouter>
        );

        expect(screen.getByRole("link", { name: /^projects$/i })).toHaveAttribute("aria-current", "page");
    });
});
