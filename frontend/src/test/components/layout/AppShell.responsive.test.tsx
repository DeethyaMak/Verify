import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { AppShell } from "@/components/layout/AppShell";
import { primaryNavigationItems, secondaryNavigationItems } from "@/components/navigation/navigationItems";

/**
 * Integration tests for FE-NAV-01 responsive navigation clarifications
 * (#10): desktop sidebar and the narrow-screen drawer must consume the
 * same `navigationItems` data and derive identical active-route state
 * from the same current route, with viewport size never affecting it.
 */
function renderShellAt(pathname: string) {
    return render(
        <MemoryRouter initialEntries={[pathname]}>
            <Routes>
                <Route path="/" element={<AppShell />}>
                    <Route path="projects/:id" element={<div data-testid="routed-content" />} />
                </Route>
            </Routes>
        </MemoryRouter>
    );
}

describe("AppShell responsive navigation", () => {
    it("given a nested route, when the mobile drawer is opened, then desktop and mobile both show every destination from the shared navigationItems data", async () => {
        const user = userEvent.setup();
        renderShellAt("/projects/123");

        await user.click(screen.getByRole("button", { name: /open navigation menu/i }));

        // Radix marks the desktop Sidebar (background content) aria-hidden
        // while the modal drawer is open, per #6 — `hidden: true` includes
        // it anyway so this structural check can see both variants.
        for (const item of [...primaryNavigationItems, ...secondaryNavigationItems]) {
            expect(
                screen.getAllByRole("link", { name: new RegExp(item.label, "i"), hidden: true })
            ).toHaveLength(2);
        }
    });

    it("given a nested project route, when the mobile drawer is opened, then both the desktop and mobile Projects link are marked active", async () => {
        const user = userEvent.setup();
        renderShellAt("/projects/123");

        await user.click(screen.getByRole("button", { name: /open navigation menu/i }));

        const projectsLinks = screen.getAllByRole("link", { name: /^projects$/i, hidden: true });
        expect(projectsLinks).toHaveLength(2);
        for (const link of projectsLinks) {
            expect(link).toHaveAttribute("aria-current", "page");
        }
    });
});
