import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { User } from "@supabase/supabase-js";

import { AccountMenu } from "@/components/navigation/AccountMenu";
import { SIGNED_OUT, type AuthValue } from "@/components/auth/auth-context";
import { WithAuth } from "@/test/helpers/auth";

const USER = { id: "u", email: "alex@example.com", user_metadata: { full_name: "Alex Kim" } } as unknown as User;

function renderMenu(signOut = jest.fn().mockResolvedValue(undefined)) {
    const auth: AuthValue = { ...SIGNED_OUT, status: "signed-in", user: USER, configured: true, signOut };
    render(
        <MemoryRouter>
            <WithAuth value={auth}>
                <AccountMenu user={USER} />
            </WithAuth>
        </MemoryRouter>
    );
    return { signOut };
}

describe("AccountMenu", () => {
    it("given the menu, when rendered, then the trigger exposes an accessible name and a closed expanded state", () => {
        renderMenu();

        expect(screen.getByRole("button", { name: /account menu/i })).toHaveAttribute("aria-expanded", "false");
    });

    it("given the trigger, when clicked, then it opens the menu and flips the expanded state", async () => {
        const user = userEvent.setup();
        renderMenu();

        await user.click(screen.getByRole("button", { name: /account menu/i }));

        expect(screen.getByRole("button", { name: /account menu/i })).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByRole("menu")).toBeInTheDocument();
    });

    it("given the open menu, when rendered, then it shows exactly Profile and Log out in order with a divider before Log out", async () => {
        const user = userEvent.setup();
        renderMenu();

        await user.click(screen.getByRole("button", { name: /account menu/i }));

        const items = screen.getAllByRole("menuitem").map((item) => item.textContent);
        expect(items).toEqual(["Profile", "Log out"]);
        expect(screen.getByRole("separator")).toBeInTheDocument();
    });

    it("given the open menu, when rendered, then it does not duplicate the sidebar's own Settings destination", async () => {
        const user = userEvent.setup();
        renderMenu();

        await user.click(screen.getByRole("button", { name: /account menu/i }));

        expect(screen.queryByRole("menuitem", { name: /settings/i })).not.toBeInTheDocument();
    });

    it("given the open menu, when rendered, then Profile links to /profile", async () => {
        const user = userEvent.setup();
        renderMenu();

        await user.click(screen.getByRole("button", { name: /account menu/i }));

        expect(screen.getByRole("menuitem", { name: /profile/i })).toHaveAttribute("href", "/profile");
    });

    it("given the open menu, when Log out is clicked, then it calls the shared signOut from auth context", async () => {
        const user = userEvent.setup();
        const { signOut } = renderMenu();
        await user.click(screen.getByRole("button", { name: /account menu/i }));

        await user.click(screen.getByRole("menuitem", { name: /log out/i }));

        expect(signOut).toHaveBeenCalled();
    });

    it("given the open menu, when Escape is pressed, then it closes and returns focus to the trigger", async () => {
        const user = userEvent.setup();
        renderMenu();
        const trigger = screen.getByRole("button", { name: /account menu/i });
        await user.click(trigger);

        await user.keyboard("{Escape}");

        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });

    it("given the open menu, when rendered, then its width tracks the trigger width and items meet a 44px minimum touch target", async () => {
        const user = userEvent.setup();
        renderMenu();

        await user.click(screen.getByRole("button", { name: /account menu/i }));

        expect(screen.getByRole("menu").className).toMatch(/--radix-dropdown-menu-trigger-width/);
        for (const item of screen.getAllByRole("menuitem")) {
            expect(item.className).toMatch(/min-h-11/);
        }
    });

    it("given the trigger, when rendered, then it carries the restrained violet open-state class contract", () => {
        renderMenu();

        expect(screen.getByRole("button", { name: /account menu/i }).className).toMatch(/data-\[state=open\]:/);
    });

    it("given the trigger's chevron, when rendered, then it points up while closed and flips down when open (per the Figma reference)", () => {
        renderMenu();

        const chevron = screen.getByRole("button", { name: /account menu/i }).querySelector("svg");
        expect(chevron?.getAttribute("class")).toMatch(/rotate-180/);
        expect(chevron?.getAttribute("class")).toMatch(/group-data-\[state=open\]:rotate-0/);
    });
});
