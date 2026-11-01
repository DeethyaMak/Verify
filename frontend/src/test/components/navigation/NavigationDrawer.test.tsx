import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Dialog } from "radix-ui";
import { MemoryRouter } from "react-router-dom";

import { NavigationDrawer } from "@/components/navigation/NavigationDrawer";
import { signedIn, WithAuth } from "@/test/helpers/auth";
import { primaryNavigationItems, secondaryNavigationItems } from "@/components/navigation/navigationItems";

/**
 * TDD tests for NavigationDrawer (FE-NAV-01 responsive clarifications).
 * Written before implementation — expected to fail (red) until
 * NavigationDrawer.tsx exists.
 *
 * NavigationDrawer only renders Dialog.Portal/Content — it must be
 * rendered inside an ancestor Dialog.Root (the real owner is
 * MobileNavigation), so tests provide one directly.
 */
function renderDrawer(open: boolean, pathname = "/new-analysis", onOpenChange = jest.fn()) {
    return render(
        <MemoryRouter initialEntries={[pathname]}>
            <WithAuth value={signedIn()}>
                <Dialog.Root open={open} onOpenChange={onOpenChange}>
                    <NavigationDrawer />
                </Dialog.Root>
            </WithAuth>
        </MemoryRouter>
    );
}

describe("NavigationDrawer", () => {
    it("given the drawer is closed, when rendered, then no dialog is present", () => {
        renderDrawer(false);

        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("given the drawer is open, when rendered, then it exposes an accessible name", () => {
        renderDrawer(true);

        expect(screen.getByRole("dialog", { name: /navigation menu/i })).toBeInTheDocument();
    });

    it("given the drawer is open, when rendered, then it shows the same navigation destinations as the desktop sidebar", () => {
        renderDrawer(true);

        for (const item of [...primaryNavigationItems, ...secondaryNavigationItems]) {
            expect(screen.getByRole("link", { name: new RegExp(item.label, "i") })).toBeInTheDocument();
        }
    });

    it("given the current route is /projects/123, when rendered, then the Projects parent item is active", () => {
        renderDrawer(true, "/projects/123");

        expect(screen.getByRole("link", { name: /^projects$/i })).toHaveAttribute("aria-current", "page");
    });

    it("given the drawer is open, when rendered, then it shows a visible close button", () => {
        renderDrawer(true);

        expect(screen.getByRole("button", { name: /close navigation menu/i })).toBeInTheDocument();
    });

    it("given the drawer is open, when the close button is clicked, then onOpenChange is called with false", async () => {
        const user = userEvent.setup();
        const onOpenChange = jest.fn();
        renderDrawer(true, "/new-analysis", onOpenChange);

        await user.click(screen.getByRole("button", { name: /close navigation menu/i }));

        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("given the drawer is open, when Escape is pressed, then onOpenChange is called with false", async () => {
        const user = userEvent.setup();
        const onOpenChange = jest.fn();
        renderDrawer(true, "/new-analysis", onOpenChange);

        await user.keyboard("{Escape}");

        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("given the drawer is open, when rendered, then it shows the account summary", () => {
        renderDrawer(true);

        const summary = screen.getByTestId("mobile-account-summary");
        expect(summary).toHaveTextContent("alex@example.com");
    });

    it("given the drawer is open, when rendered, then its width is capped to prevent horizontal overflow at narrow viewports", () => {
        renderDrawer(true);

        expect(screen.getByRole("dialog", { name: /navigation menu/i })).toHaveClass("max-w-[85vw]");
    });

    it("given the drawer, when rendered, then no animation or transition classes are applied (reduced motion is respected by having no motion)", () => {
        renderDrawer(true);

        const dialog = screen.getByRole("dialog", { name: /navigation menu/i });
        const overlay = screen.getByTestId("navigation-drawer-overlay");
        expect(overlay).not.toBeNull();
        expect(dialog.className).not.toMatch(/animate-|transition-/);
        expect(overlay.className).not.toMatch(/animate-|transition-/);
    });
});
