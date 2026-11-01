import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { User } from "@supabase/supabase-js";

import { AccountSummary } from "@/components/navigation/AccountSummary";
import { SIGNED_OUT, type AuthValue } from "@/components/auth/auth-context";
import { signedIn, WithAuth } from "@/test/helpers/auth";

function renderSummary(auth: AuthValue) {
    return render(
        <MemoryRouter>
            <WithAuth value={auth}>
                <AccountSummary />
            </WithAuth>
        </MemoryRouter>
    );
}

describe("AccountSummary", () => {
    it("shows the email's first part as the name when the profile has none", () => {
        renderSummary(signedIn());

        expect(screen.getByText("alex")).toBeInTheDocument();
    });

    it("prefers the profile's full name", () => {
        const user = { id: "u", email: "a@b.co", user_metadata: { full_name: "Alex Kim" } } as unknown as User;
        renderSummary(signedIn({ user }));

        expect(screen.getByText("Alex Kim")).toBeInTheDocument();
    });

    it("opens the account menu and signs the user out from the Log out item", async () => {
        const user = userEvent.setup();
        const signOut = jest.fn().mockResolvedValue(undefined);
        renderSummary(signedIn({ signOut }));

        await user.click(screen.getByRole("button", { name: /account menu/i }));
        await user.click(screen.getByRole("menuitem", { name: /log out/i }));

        expect(signOut).toHaveBeenCalled();
    });

    it("offers a sign-in link when signed out", () => {
        renderSummary(SIGNED_OUT);

        expect(screen.getByText("Not signed in")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    });
});
