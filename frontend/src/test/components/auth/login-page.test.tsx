import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { LoginPage } from "@/components/auth/login-page";
import { signedIn, signedOut, WithAuth } from "@/test/helpers/auth";
import type { AuthValue } from "@/components/auth/auth-context";

function renderLogin(auth: AuthValue, state?: { from: string }) {
    return render(
        <MemoryRouter initialEntries={[{ pathname: "/login", state }]}>
            <WithAuth value={auth}>
                <Routes>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/projects" element={<div data-testid="projects" />} />
                    <Route path="/new-analysis" element={<div data-testid="new-analysis" />} />
                </Routes>
            </WithAuth>
        </MemoryRouter>
    );
}

async function fill(user: ReturnType<typeof userEvent.setup>, email: string, password: string) {
    await user.type(screen.getByLabelText("Email"), email);
    await user.type(screen.getByLabelText("Password"), password);
}

describe("LoginPage", () => {
    it("signs in with the trimmed email and the password", async () => {
        const user = userEvent.setup();
        const signIn = jest.fn().mockResolvedValue(undefined);
        renderLogin(signedOut({ signIn }));

        await fill(user, "  alex@example.com ", "secret1");
        await user.click(screen.getByRole("button", { name: "Sign in" }));

        expect(signIn).toHaveBeenCalledWith("alex@example.com", "secret1");
    });

    it("shows the reason when sign-in fails", async () => {
        const user = userEvent.setup();
        renderLogin(signedOut({ signIn: jest.fn().mockRejectedValue(new Error("Invalid login credentials")) }));

        await fill(user, "alex@example.com", "wrong");
        await user.click(screen.getByRole("button", { name: "Sign in" }));

        expect(await screen.findByRole("alert")).toHaveTextContent("Invalid login credentials");
    });

    it("creates an account and, when the email must be confirmed, says so and returns to sign-in", async () => {
        const user = userEvent.setup();
        const signUp = jest.fn().mockResolvedValue({ needsConfirmation: true });
        renderLogin(signedOut({ signUp }));

        await user.click(screen.getByRole("button", { name: "Create an account" }));
        await fill(user, "alex@example.com", "secret1");
        await user.click(screen.getByRole("button", { name: "Create account" }));

        expect(signUp).toHaveBeenCalledWith("alex@example.com", "secret1");
        expect(await screen.findByRole("status")).toHaveTextContent("Check your email");
        expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    });

    it("refuses a password that is too short before calling Supabase", async () => {
        const user = userEvent.setup();
        const signUp = jest.fn();
        renderLogin(signedOut({ signUp }));

        await user.click(screen.getByRole("button", { name: "Create an account" }));
        await fill(user, "alex@example.com", "abc");
        await user.click(screen.getByRole("button", { name: "Create account" }));

        expect(screen.getByRole("alert")).toHaveTextContent("at least 6 characters");
        expect(signUp).not.toHaveBeenCalled();
    });

    it("sends a signed-in user back to the page they came from, or to New Analysis", () => {
        const { unmount } = renderLogin(signedIn(), { from: "/projects" });
        expect(screen.getByTestId("projects")).toBeInTheDocument();
        unmount();

        renderLogin(signedIn());
        expect(screen.getByTestId("new-analysis")).toBeInTheDocument();
    });

    it("explains a missing configuration and disables the form", () => {
        renderLogin(signedOut({ configured: false }));

        expect(screen.getByRole("alert")).toHaveTextContent("not configured");
        expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();
    });
});
