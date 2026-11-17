import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";

import { AppShell } from "@/components/layout/AppShell";

/**
 * TDD tests for FE-NAV-05 subtask 4: the desktop `WorkspaceHeader` and the
 * existing mobile-only header must be mutually exclusive at their
 * respective breakpoints, and resizing must never produce duplicate
 * breadcrumb UI within a single header.
 *
 * Per Design Clarification #8, responsive behavior is verified via the
 * same Tailwind class-assertion pattern already used elsewhere in this
 * repo (no viewport/matchMedia simulation infrastructure is added) — real
 * visual handoff is confirmed by manual browser validation (Subtask 5).
 */
function renderShell(initialPath: string, childContent: React.ReactNode) {
    return render(
        <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
                <Route path="/" element={<AppShell />}>
                    <Route path="new-analysis" element={childContent} />
                </Route>
            </Routes>
        </MemoryRouter>
    );
}

describe("AppShell desktop/mobile header handoff", () => {
    it("given both headers, when rendered, then their responsive classes are complementary (mobile below lg, desktop at lg and up)", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        const desktopHeader = screen.getByTestId("workspace-header");
        const mobileTrigger = screen.getByRole("button", { name: /open navigation menu/i });
        const mobileHeader = mobileTrigger.closest("header");
        expect(mobileHeader).not.toBeNull();

        // Mobile header: visible below `lg`, hidden at `lg` and up.
        expect(mobileHeader?.className).toMatch(/(?:^|\s)lg:hidden(?:\s|$)/);
        expect(mobileHeader?.className).not.toMatch(/(?:^|\s)hidden(?:\s|$)/);

        // Desktop header: hidden below `lg`, visible at `lg` and up.
        expect(desktopHeader.className).toMatch(/(?:^|\s)hidden(?:\s|$)/);
        expect(desktopHeader.className).toMatch(/(?:^|\s)lg:flex(?:\s|$)/);
        expect(desktopHeader.className).not.toMatch(/(?:^|\s)lg:hidden(?:\s|$)/);
    });

    it("given the shell, when rendered, then exactly two breadcrumb landmarks exist (one per header) and neither header has more than one", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        const breadcrumbs = screen.getAllByRole("navigation", { name: /breadcrumb/i });
        expect(breadcrumbs).toHaveLength(2);

        const desktopHeader = screen.getByTestId("workspace-header");
        const mobileTrigger = screen.getByRole("button", { name: /open navigation menu/i });
        const mobileHeader = mobileTrigger.closest("header") as HTMLElement;

        expect(within(desktopHeader).getAllByRole("navigation", { name: /breadcrumb/i })).toHaveLength(1);
        expect(within(mobileHeader).getAllByRole("navigation", { name: /breadcrumb/i })).toHaveLength(1);
    });

    it("given a route change, when navigation occurs, then only one breadcrumb per header still exists (no duplication)", async () => {
        const user = userEvent.setup();
        function NavButton() {
            const navigate = useNavigate();
            return (
                <button type="button" onClick={() => navigate("/projects")}>
                    Go to Projects
                </button>
            );
        }
        render(
            <MemoryRouter initialEntries={["/new-analysis"]}>
                <Routes>
                    <Route
                        path="/"
                        element={
                            <>
                                <AppShell />
                                <NavButton />
                            </>
                        }
                    >
                        <Route path="new-analysis" element={<div data-testid="routed-content">Analysis Content</div>} />
                        <Route path="projects" element={<div data-testid="routed-content">Projects</div>} />
                    </Route>
                </Routes>
            </MemoryRouter>
        );

        expect(screen.getAllByRole("navigation", { name: /breadcrumb/i })).toHaveLength(2);

        await user.click(screen.getByRole("button", { name: /go to projects/i }));

        const breadcrumbs = screen.getAllByRole("navigation", { name: /breadcrumb/i });
        expect(breadcrumbs).toHaveLength(2);
        for (const breadcrumb of breadcrumbs) {
            expect(breadcrumb).toHaveTextContent("Projects");
        }
    });
});
