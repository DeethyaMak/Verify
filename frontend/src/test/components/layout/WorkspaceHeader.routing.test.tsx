import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";

import { WorkspaceHeader } from "@/components/layout/WorkspaceHeader";

/**
 * Tests for FE-NAV-05 subtask 2: WorkspaceHeader hosts the FE-NAV-04
 * `Breadcrumb` without duplicating its route-to-label metadata, so route
 * changes must keep updating the breadcrumb shown inside the desktop
 * header exactly as they do in the existing mobile header.
 *
 * Per FE-NAV-04, "Workspace" is static text and the `>` separator is a
 * `ChevronRight` icon (not a literal character), so "Workspace > Code
 * Review" is asserted here as two separate text fragments rather than one
 * literal string.
 */
function RouteChangeHarness() {
    const navigate = useNavigate();
    return (
        <>
            <WorkspaceHeader />
            <button type="button" onClick={() => navigate("/history")}>
                Go to History
            </button>
        </>
    );
}

describe("WorkspaceHeader breadcrumb integration", () => {
    it("given /new-analysis, when the header renders, then it shows Workspace > Code Review", () => {
        render(
            <MemoryRouter initialEntries={["/new-analysis"]}>
                <WorkspaceHeader />
            </MemoryRouter>
        );

        const header = screen.getByRole("banner");
        expect(header).toHaveTextContent("Workspace");
        expect(header).toHaveTextContent("Code Review");
    });

    it.each([
        ["/projects", "Projects"],
        ["/history", "History"],
        ["/documentation", "Documentation"],
        ["/profile", "Profile"],
        ["/settings", "Settings"],
    ])("given %s, when the header renders, then it shows the %s breadcrumb label", (path, label) => {
        render(
            <MemoryRouter initialEntries={[path]}>
                <WorkspaceHeader />
            </MemoryRouter>
        );

        expect(screen.getByRole("banner")).toHaveTextContent(label);
    });

    it("given a route change, when navigation occurs, then the desktop breadcrumb updates to match the new route", async () => {
        const user = userEvent.setup();
        render(
            <MemoryRouter initialEntries={["/projects"]}>
                <Routes>
                    <Route path="*" element={<RouteChangeHarness />} />
                </Routes>
            </MemoryRouter>
        );

        expect(screen.getByRole("banner")).toHaveTextContent("Projects");

        await user.click(screen.getByRole("button", { name: /go to history/i }));

        expect(screen.getByRole("banner")).toHaveTextContent("History");
    });
});
