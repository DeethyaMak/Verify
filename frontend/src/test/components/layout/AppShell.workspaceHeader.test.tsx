import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { AppShell } from "@/components/layout/AppShell";

/**
 * TDD tests for FE-NAV-05 subtask 3: wiring the persistent desktop
 * `WorkspaceHeader` into `AppShell`, above `<main>` and to the right of
 * the persistent `Sidebar`, without overlap or disturbing the existing
 * mobile-only header.
 *
 * The existing mobile-only `<header>` (FE-NAV-01/FE-NAV-04) is already an
 * implicit `banner` landmark, so once both headers co-exist,
 * `getByRole("banner")` would match either one ambiguously. Tests here
 * target the desktop header specifically via its `workspace-header`
 * test id instead.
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

describe("AppShell desktop WorkspaceHeader integration", () => {
    it("given the shell, when rendered, then the desktop WorkspaceHeader appears alongside the persistent sidebar and routed content", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        expect(screen.getByRole("navigation", { name: /primary/i })).toBeInTheDocument();
        expect(screen.getByTestId("workspace-header")).toBeInTheDocument();
        expect(screen.getByTestId("routed-content")).toBeInTheDocument();
    });

    it("given the shell, when rendered, then the WorkspaceHeader is a sibling of <main>, not nested inside or around it", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        const header = screen.getByTestId("workspace-header");
        const main = screen.getByRole("main");
        expect(header.contains(main)).toBe(false);
        expect(main.contains(header)).toBe(false);
    });

    it("given the shell, when rendered, then the WorkspaceHeader is not nested inside the sidebar (begins to its right)", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        const sidebar = screen.getByRole("navigation", { name: /primary/i });
        const header = screen.getByTestId("workspace-header");
        expect(sidebar.contains(header)).toBe(false);
        expect(header.contains(sidebar)).toBe(false);
    });

    it("given the shell, when rendered, then the WorkspaceHeader appears before <main> in the content column (above page content)", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        const header = screen.getByTestId("workspace-header");
        const main = screen.getByRole("main");
        const position = header.compareDocumentPosition(main);
        expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("given the shell, when rendered, then <main> keeps its independently-scrollable class contract", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        const main = screen.getByRole("main");
        expect(main.className).toMatch(/(?:^|\s)overflow-y-auto(?:\s|$)/);
    });

    it("given the shell, when rendered, then the sidebar keeps its full-height class contract", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        const sidebar = screen.getByRole("navigation", { name: /primary/i });
        expect(sidebar.className).toMatch(/(?:^|\s)h-screen(?:\s|$)/);
    });

    it("given the shell, when rendered, then the existing mobile-only header is unaffected and still present", () => {
        renderShell("/new-analysis", <div data-testid="routed-content">Analysis Content</div>);

        expect(screen.getByRole("button", { name: /open navigation menu/i })).toBeInTheDocument();
    });
});
