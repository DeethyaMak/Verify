import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import App from "@/App";
import { signedIn, signedOut, WithAuth } from "@/test/helpers/auth";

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
                        <WithAuth value={signedIn()}>
                            <App />
                        </WithAuth>
                    </MemoryRouter>
                )
            ).not.toThrow();
        }
    );

    it("given /projects, when rendered, then the sidebar marks Projects as the active route", () => {
        render(
            <MemoryRouter initialEntries={["/projects"]}>
                <WithAuth value={signedIn()}>
                    <App />
                </WithAuth>
            </MemoryRouter>
        );

        expect(screen.getByRole("link", { name: /^projects$/i })).toHaveAttribute("aria-current", "page");
    });

    it.each(["/projects", "/history", "/settings", "/profile"])(
        "given a signed-out visitor at %s, when rendered, then they are sent to the login page",
        (path) => {
            render(
                <MemoryRouter initialEntries={[path]}>
                    <WithAuth value={signedOut()}>
                        <App />
                    </WithAuth>
                </MemoryRouter>
            );

            expect(screen.getByTestId("login-page")).toBeInTheDocument();
        }
    );

    it.each(["/", "/new-analysis"])(
        "given a signed-out visitor at %s, when the app starts, then New Analysis is shown without signing in",
        (path) => {
            render(
                <MemoryRouter initialEntries={[path]}>
                    <WithAuth value={signedOut()}>
                        <App />
                    </WithAuth>
                </MemoryRouter>
            );

            expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
            expect(screen.queryByTestId("login-page")).not.toBeInTheDocument();
        }
    );

    it("given a signed-out visitor at /documentation, when rendered, then the page is shown with a prompt to sign in, not a redirect", () => {
        render(
            <MemoryRouter initialEntries={["/documentation"]}>
                <WithAuth value={signedOut()}>
                    <App />
                </WithAuth>
            </MemoryRouter>
        );

        expect(screen.getByTestId("documentation-page")).toBeInTheDocument();
        expect(screen.getByTestId("documentation-sign-in")).toBeInTheDocument();
        expect(screen.queryByTestId("login-page")).not.toBeInTheDocument();
    });

    it("given a signed-in user, when they open New Analysis, then the page is shown", () => {
        render(
            <MemoryRouter initialEntries={["/new-analysis"]}>
                <WithAuth value={signedIn()}>
                    <App />
                </WithAuth>
            </MemoryRouter>
        );

        expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
    });

    it("given sign-in is not configured, when a visitor opens New Analysis, then the page is still available", () => {
        render(
            <MemoryRouter initialEntries={["/new-analysis"]}>
                <WithAuth value={{ ...signedOut(), configured: false }}>
                    <App />
                </WithAuth>
            </MemoryRouter>
        );

        expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
    });

    it("given a signed-in user at /profile, when rendered, then the profile card is shown", () => {
        render(
            <MemoryRouter initialEntries={["/profile"]}>
                <WithAuth value={signedIn()}>
                    <App />
                </WithAuth>
            </MemoryRouter>
        );

        expect(screen.getByTestId("profile-card")).toBeInTheDocument();
    });

        it("given a signed-in user at /settings, when rendered, then the Settings page is shown (not redirected to Profile)", () => {
        render(
            <MemoryRouter initialEntries={["/settings"]}>
                <WithAuth value={signedIn()}>
                    <App />
                </WithAuth>
            </MemoryRouter>
        );

        expect(screen.getByTestId("settings-page")).toBeInTheDocument();
        expect(screen.queryByTestId("profile-card")).not.toBeInTheDocument();
    });
});
