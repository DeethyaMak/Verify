import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { User } from "@supabase/supabase-js";

import { SettingsPage } from "@/components/settings/settings-page";
import { signedIn, TEST_USER, WithAuth } from "@/test/helpers/auth";

function renderSettings(value = signedIn()) {
    return render(
        <MemoryRouter>
            <WithAuth value={value}>
                <SettingsPage />
            </WithAuth>
        </MemoryRouter>
    );
}

describe("SettingsPage profile card", () => {
    it("given a signed-in user, when rendered, then it shows their name and email", () => {
        renderSettings();

        const card = screen.getByTestId("profile-card");
        expect(card).toHaveTextContent("alex");
        expect(card).toHaveTextContent("alex@example.com");
    });

    it("given a user with a full name, when rendered, then the name is shown instead of the email", () => {
        const user = { ...TEST_USER, user_metadata: { full_name: "Alex Rivera" } } as unknown as User;
        renderSettings(signedIn({ user }));

        expect(screen.getByText("Alex Rivera")).toBeInTheDocument();
        expect(screen.getByText("AL")).toBeInTheDocument();
    });

    it("given a user with a creation date, when rendered, then it shows when they joined", () => {
        const user = { ...TEST_USER, created_at: "2026-09-01T12:00:00Z" } as unknown as User;
        renderSettings(signedIn({ user }));

        expect(screen.getByText("Member since")).toBeInTheDocument();
    });

    it("given the sign out button, when clicked, then it signs the user out", () => {
        const signOut = jest.fn().mockResolvedValue(undefined);
        renderSettings(signedIn({ signOut }));

        fireEvent.click(screen.getByRole("button", { name: /sign out/i }));

        expect(signOut).toHaveBeenCalledTimes(1);
    });
});
