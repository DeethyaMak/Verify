import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { AppShell } from "@/components/layout/AppShell";
import { WorkspaceHeader } from "@/components/layout/WorkspaceHeader";

/**
 * TDD tests for FE-NAV-05 subtask 5: automated regression coverage for the
 * overflow/truncation/gutter/proportions requirements that can be
 * expressed as class-contract assertions. The remaining requirements in
 * this subtask (visual truncation at real widths, 200% browser zoom,
 * unclipped focus indicators) are manual-only and are not simulated here
 * — see the manual verification notes recorded in the issue checkpoint.
 */
describe("WorkspaceHeader overflow and layout contract", () => {
    it("given the header, when rendered, then the breadcrumb's truncation contract (min-w-0/truncate) is preserved inside it", () => {
        render(
            <MemoryRouter initialEntries={["/new-analysis"]}>
                <WorkspaceHeader />
            </MemoryRouter>
        );

        const breadcrumb = screen.getByRole("navigation", { name: /breadcrumb/i });
        expect(breadcrumb.className).toMatch(/(?:^|\s)min-w-0(?:\s|$)/);
        expect(breadcrumb.className).toMatch(/(?:^|\s)flex-1(?:\s|$)/);

        const currentLabel = screen.getByText("Code Review");
        expect(currentLabel.className).toMatch(/(?:^|\s)truncate(?:\s|$)/);
        expect(currentLabel.className).toMatch(/(?:^|\s)min-w-0(?:\s|$)/);
    });

    it("given the header, when rendered, then its horizontal gutter matches the page-content gutter token (px-6)", () => {
        render(
            <MemoryRouter initialEntries={["/new-analysis"]}>
                <WorkspaceHeader />
            </MemoryRouter>
        );

        const header = screen.getByTestId("workspace-header");
        expect(header.className).toMatch(/(?:^|\s)px-6(?:\s|$)/);
    });

    it("given the shell, when rendered, then the persistent sidebar keeps its approved 208px (w-52) width alongside the desktop header", () => {
        render(
            <MemoryRouter initialEntries={["/new-analysis"]}>
                <Routes>
                    <Route path="/" element={<AppShell />}>
                        <Route path="new-analysis" element={<div data-testid="routed-content" />} />
                    </Route>
                </Routes>
            </MemoryRouter>
        );

        const sidebar = screen.getByRole("navigation", { name: /primary/i });
        expect(sidebar.className).toMatch(/(?:^|\s)w-52(?:\s|$)/);
        expect(screen.getByTestId("workspace-header")).toBeInTheDocument();
    });
});
