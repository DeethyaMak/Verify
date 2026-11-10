import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";

import { SettingsPage } from "@/components/settings/settings-page";
import { signedIn, TEST_USER, WithAuth } from "@/test/helpers/auth";

function renderSettings(overrides = {}) {
    const value = signedIn(overrides);
    render(
        <WithAuth value={value}>
            <SettingsPage />
        </WithAuth>
    );
    return value;
}

function typeName(text: string) {
    fireEvent.change(screen.getByRole("textbox", { name: "Display name" }), { target: { value: text } });
}

describe("SettingsPage display name", () => {
    it("given a user with a saved name, when rendered, then the box starts with that name", () => {
        const user = { ...TEST_USER, user_metadata: { full_name: "Alex Rivera" } } as unknown as User;
        renderSettings({ user });

        expect(screen.getByRole("textbox", { name: "Display name" })).toHaveValue("Alex Rivera");
    });

    it("given a new name, when saved, then it is trimmed, sent, and a confirmation is shown", async () => {
        const updateDisplayName = jest.fn().mockResolvedValue(undefined);
        renderSettings({ updateDisplayName });

        typeName("  Josh Bates  ");
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Saved."));
        expect(updateDisplayName).toHaveBeenCalledWith("Josh Bates");
    });

    it("given an empty name, when saved, then it shows an error and sends nothing", () => {
        const updateDisplayName = jest.fn();
        renderSettings({ updateDisplayName });

        typeName("   ");
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(screen.getByRole("alert")).toHaveTextContent("Enter a display name.");
        expect(updateDisplayName).not.toHaveBeenCalled();
    });

    it("given a name over 50 characters, when saved, then it shows an error and sends nothing", () => {
        const updateDisplayName = jest.fn();
        renderSettings({ updateDisplayName });

        typeName("a".repeat(51));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(screen.getByRole("alert")).toHaveTextContent("50 characters or fewer");
        expect(updateDisplayName).not.toHaveBeenCalled();
    });

    it("given Supabase rejects the change, when saved, then its message is shown", async () => {
        const updateDisplayName = jest.fn().mockRejectedValue(new Error("Network error"));
        renderSettings({ updateDisplayName });

        typeName("Josh");
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Network error"));
    });
});