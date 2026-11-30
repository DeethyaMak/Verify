import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { AppShell } from "@/components/layout/AppShell";

/**
 * TDD tests for AppShell (FE-NAV-01, subtask 4).
 * Written before implementation — expected to fail (red) until
 * AppShell.tsx exists.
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

describe("AppShell", () => {
    it("given routed content, when rendered, then the sidebar and routed content both appear", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        expect(screen.getByRole("navigation", { name: /primary/i })).toBeInTheDocument();
        expect(screen.getByTestId("routed-content")).toBeInTheDocument();
    });

    it("given the shell, when rendered, then the content area is a sibling of the sidebar (not nested inside it)", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        const nav = screen.getByRole("navigation", { name: /primary/i });
        const content = screen.getByTestId("routed-content");
        expect(nav.contains(content)).toBe(false);
        expect(content.contains(nav)).toBe(false);
    });

    it("given the shell, when rendered, then a narrow-screen menu trigger is available in the page chrome", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        expect(screen.getByRole("button", { name: /open navigation menu/i })).toBeInTheDocument();
    });

    it("given the shell, when rendered, then the narrow-screen header chrome only shows below lg (responsive class contract)", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        const trigger = screen.getByRole("button", { name: /open navigation menu/i });
        const header = trigger.closest("header");
        expect(header).not.toBeNull();
        expect(header?.className).toMatch(/(?:^|\s)lg:hidden(?:\s|$)/);
    });

    it("given a routed section, when rendered, then the workspace breadcrumb for that route appears in the same header as the menu trigger (FE-NAV-04)", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        const trigger = screen.getByRole("button", { name: /open navigation menu/i });
        const header = trigger.closest("header");
        expect(header).not.toBeNull();
        // FE-NAV-05 also renders a Breadcrumb inside the desktop
        // WorkspaceHeader; both coexist in the DOM (visibility is CSS-driven),
        // so scope this query to the mobile header's own breadcrumb rather
        // than asserting a single breadcrumb landmark exists (Design
        // Clarification #2).
        const breadcrumb = within(header as HTMLElement).getByRole("navigation", { name: /breadcrumb/i });
        expect(header?.contains(breadcrumb)).toBe(true);
        expect(breadcrumb).toHaveTextContent("Code Review");
    });

    it("given the mobile drawer is open, when rendered, then the persistent sidebar is hidden from assistive tech and excluded from the accessible tree", async () => {
        const user = userEvent.setup();
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        await user.click(screen.getByRole("button", { name: /open navigation menu/i }));

        expect(screen.queryByRole("navigation", { name: /primary/i })).not.toBeInTheDocument();
        const hiddenSidebar = screen.getByRole("navigation", { name: /primary/i, hidden: true });
        expect(hiddenSidebar.closest('[aria-hidden="true"]')).not.toBeNull();
    });
});
