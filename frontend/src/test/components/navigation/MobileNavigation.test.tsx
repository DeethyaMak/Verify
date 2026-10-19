import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import { MobileNavigation } from "@/components/navigation/MobileNavigation";

/**
 * TDD tests for MobileNavigation (FE-NAV-01 responsive clarifications).
 * Written before implementation — expected to fail (red) until
 * MobileNavigation.tsx exists.
 *
 * Owns the trigger + drawer open state and closes the drawer whenever
 * the route changes (covers nav-link selection, browser back/forward),
 * using only a route-change effect — no window.innerWidth/matchMedia.
 */
function LocationProbe() {
    return <span data-testid="current-path">{useLocation().pathname}</span>;
}

function renderAt(pathname: string) {
    return render(
        <MemoryRouter initialEntries={[pathname]}>
            <LocationProbe />
            <Routes>
                <Route path="*" element={<MobileNavigation />} />
            </Routes>
        </MemoryRouter>
    );
}


describe("MobileNavigation", () => {
    it("given the drawer is closed, when the trigger is clicked, then the drawer opens", async () => {
        const user = userEvent.setup();
        renderAt("/new-analysis");
        const trigger = screen.getByRole("button", { name: /open navigation menu/i });

        await user.click(trigger);

        // Radix marks background content (including the trigger) aria-hidden
        // while the modal drawer is open, so assert on the captured node
        // directly rather than re-querying by role.
        expect(screen.getByRole("dialog", { name: /navigation menu/i })).toBeInTheDocument();
        expect(trigger).toHaveAttribute("aria-expanded", "true");
    });

    it("given the drawer is open, when a navigation destination is selected, then the drawer closes and the route changes", async () => {
        const user = userEvent.setup();
        renderAt("/new-analysis");

        await user.click(screen.getByRole("button", { name: /open navigation menu/i }));
        await user.click(screen.getByRole("link", { name: /^projects$/i }));

        await waitFor(() => {
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });
        expect(screen.getByTestId("current-path")).toHaveTextContent("/projects");
    });

    it("given the drawer is open, when Escape is pressed, then focus returns to the trigger", async () => {
        const user = userEvent.setup();
        renderAt("/new-analysis");
        const trigger = screen.getByRole("button", { name: /open navigation menu/i });

        await user.click(trigger);
        await user.keyboard("{Escape}");

        await waitFor(() => {
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });
        await waitFor(() => {
            expect(trigger).toHaveFocus();
        });
    });

    it("given the drawer is closed, when the trigger is clicked, then focus moves into the drawer content", async () => {
        const user = userEvent.setup();
        renderAt("/new-analysis");

        await user.click(screen.getByRole("button", { name: /open navigation menu/i }));

        const dialog = screen.getByRole("dialog", { name: /navigation menu/i });
        await waitFor(() => {
            expect(dialog.contains(document.activeElement)).toBe(true);
        });
    });

    it("given the drawer is open, when Tab is pressed repeatedly past the last focusable element, then focus is contained within the drawer", async () => {
        const user = userEvent.setup();
        renderAt("/new-analysis");

        await user.click(screen.getByRole("button", { name: /open navigation menu/i }));
        const dialog = screen.getByRole("dialog", { name: /navigation menu/i });

        // Exceeds the drawer's focusable item count (close button + nav links)
        // to also exercise wrap-around back to the start of the focus trap.
        for (let i = 0; i < 10; i += 1) {
            await user.tab();
            expect(dialog.contains(document.activeElement)).toBe(true);
        }
    });
});
