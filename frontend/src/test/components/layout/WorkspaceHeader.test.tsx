import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { WorkspaceHeader } from "@/components/layout/WorkspaceHeader";

/**
 * TDD tests for WorkspaceHeader (FE-NAV-05, subtask 1).
 * Written before implementation — expected to fail (red) until
 * WorkspaceHeader.tsx exists.
 */
function renderHeader(initialPath: string) {
    return render(
        <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
                <Route path="*" element={<WorkspaceHeader />} />
            </Routes>
        </MemoryRouter>
    );
}

describe("WorkspaceHeader", () => {
    it("given the header, when rendered, then a header landmark is present", () => {
        renderHeader("/new-analysis");

        expect(screen.getByRole("banner")).toBeInTheDocument();
    });

    it("given a routed section, when rendered, then the workspace breadcrumb appears inside the header", () => {
        renderHeader("/new-analysis");

        const header = screen.getByRole("banner");
        const breadcrumb = screen.getByRole("navigation", { name: /breadcrumb/i });
        expect(header.contains(breadcrumb)).toBe(true);
        expect(breadcrumb).toHaveTextContent("Code Review");
    });

    it("given the header, when rendered, then it only shows at the lg breakpoint and up (responsive class contract)", () => {
        renderHeader("/new-analysis");

        const header = screen.getByRole("banner");
        expect(header.className).toMatch(/(?:^|\s)hidden(?:\s|$)/);
        expect(header.className).toMatch(/(?:^|\s)lg:flex(?:\s|$)/);
    });

    it("given the header, when rendered, then it does not render a <main> element (stays separate from page content)", () => {
        renderHeader("/new-analysis");

        expect(screen.queryByRole("main")).not.toBeInTheDocument();
    });
});
