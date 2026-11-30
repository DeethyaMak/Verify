import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { RequireAuth } from "@/components/auth/require-auth";
import { SIGNED_OUT, type AuthValue } from "@/components/auth/auth-context";
import { signedIn, signedOut, WithAuth } from "@/test/helpers/auth";

function renderAt(auth: AuthValue) {
    return render(
        <MemoryRouter initialEntries={["/projects"]}>
            <WithAuth value={auth}>
                <Routes>
                    <Route path="/login" element={<div data-testid="login" />} />
                    <Route element={<RequireAuth />}>
                        <Route path="/projects" element={<div data-testid="projects" />} />
                    </Route>
                </Routes>
            </WithAuth>
        </MemoryRouter>
    );
}

describe("RequireAuth", () => {
    it("shows the protected page to a signed-in user", () => {
        renderAt(signedIn());

        expect(screen.getByTestId("projects")).toBeInTheDocument();
    });

    it("sends a signed-out visitor to /login", () => {
        renderAt(signedOut());

        expect(screen.getByTestId("login")).toBeInTheDocument();
    });

    it("waits while the session is being restored instead of redirecting", () => {
        renderAt({ ...SIGNED_OUT, status: "loading" });

        expect(screen.getByTestId("auth-loading")).toBeInTheDocument();
        expect(screen.queryByTestId("login")).not.toBeInTheDocument();
    });
});
