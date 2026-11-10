import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";

import { Breadcrumb } from "@/components/navigation/Breadcrumb";

/**
 * Tests for FE-NAV-04 subtask 4: the breadcrumb derives entirely from the
 * current route (`useLocation`), with no component-local state, so it
 * must resolve correctly on direct URL navigation, on a fresh mount at a
 * deep route (simulating a refresh), and across browser Back/Forward.
 */
function BackForwardHarness() {
    const navigate = useNavigate();
    return (
        <>
            <Breadcrumb />
            <button type="button" onClick={() => navigate(-1)}>
                Go Back
            </button>
            <button type="button" onClick={() => navigate(1)}>
                Go Forward
            </button>
        </>
    );
}

describe("Breadcrumb routing behavior", () => {
    it("given a direct URL navigation to a deep route, when the app first mounts there, then the breadcrumb shows the correct label immediately", () => {
        render(
            <MemoryRouter initialEntries={["/settings"]}>
                <Breadcrumb />
            </MemoryRouter>
        );

        expect(screen.getByRole("navigation", { name: /breadcrumb/i })).toHaveTextContent("Settings");
    });

    it("given a refresh (fresh mount) at a deep route, when rendered, then the breadcrumb shows the correct label with no stale/prior-route state", () => {
        // A refresh has no in-memory history of prior routes — simulated here
        // as a fresh render whose only history entry is the deep route itself.
        render(
            <MemoryRouter initialEntries={["/profile"]}>
                <Breadcrumb />
            </MemoryRouter>
        );

        expect(screen.getByRole("navigation", { name: /breadcrumb/i })).toHaveTextContent("Profile");
    });

    it("given browser Back and Forward navigation, when triggered, then the breadcrumb updates to match each route", async () => {
        const user = userEvent.setup();
        render(
            <MemoryRouter initialEntries={["/projects", "/history"]} initialIndex={1}>
                <Routes>
                    <Route path="*" element={<BackForwardHarness />} />
                </Routes>
            </MemoryRouter>
        );

        expect(screen.getByRole("navigation", { name: /breadcrumb/i })).toHaveTextContent("History");

        await user.click(screen.getByRole("button", { name: /go back/i }));
        expect(screen.getByRole("navigation", { name: /breadcrumb/i })).toHaveTextContent("Projects");

        await user.click(screen.getByRole("button", { name: /go forward/i }));
        expect(screen.getByRole("navigation", { name: /breadcrumb/i })).toHaveTextContent("History");
    });
});
