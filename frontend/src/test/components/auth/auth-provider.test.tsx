import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Session } from "@supabase/supabase-js";

import { useAuth } from "@/components/auth/auth-context";
import { AuthProvider, type AuthClient } from "@/components/auth/auth-provider";
import { getAccessToken } from "@/lib/auth-token";

const SESSION = {
    access_token: "token-123",
    user: { id: "user-1", email: "alex@example.com", user_metadata: {} },
} as unknown as Session;

function fakeClient(initial: Session | null) {
    let listener: ((event: string, session: Session | null) => void) | undefined;
    const unsubscribe = jest.fn();
    const auth = {
        getSession: jest.fn().mockResolvedValue({ data: { session: initial } }),
        onAuthStateChange: jest.fn((callback) => {
            listener = callback;
            return { data: { subscription: { unsubscribe } } };
        }),
        signInWithPassword: jest.fn().mockResolvedValue({ error: null }),
        signUp: jest.fn().mockResolvedValue({ data: { session: null }, error: null }),
        signOut: jest.fn().mockResolvedValue({ error: null }),
    };
    return { client: { auth } as unknown as AuthClient, auth, unsubscribe, emit: (s: Session | null) => listener?.("X", s) };
}

function Probe() {
    const { status, user, signIn, signUp, signOut } = useAuth();
    return (
        <div>
            <span data-testid="status">{status}</span>
            <span data-testid="email">{user?.email ?? "none"}</span>
            <button onClick={() => signIn("a@b.co", "pw").catch((e) => (document.title = e.message))}>in</button>
            <button onClick={() => signUp("a@b.co", "pw").then((r) => (document.title = String(r.needsConfirmation)))}>up</button>
            <button onClick={() => void signOut()}>out</button>
        </div>
    );
}

describe("AuthProvider", () => {
    it("starts loading, then reports the stored session", async () => {
        const { client } = fakeClient(SESSION);
        render(
            <AuthProvider client={client}>
                <Probe />
            </AuthProvider>
        );

        expect(screen.getByTestId("status")).toHaveTextContent("loading");
        expect(await screen.findByText("signed-in")).toBeInTheDocument();
        expect(screen.getByTestId("email")).toHaveTextContent("alex@example.com");
    });

    it("reports signed out when there is no session, and follows later changes", async () => {
        const { client, emit } = fakeClient(null);
        render(
            <AuthProvider client={client}>
                <Probe />
            </AuthProvider>
        );
        expect(await screen.findByText("signed-out")).toBeInTheDocument();

        act(() => emit(SESSION));
        expect(screen.getByTestId("status")).toHaveTextContent("signed-in");

        act(() => emit(null));
        expect(screen.getByTestId("status")).toHaveTextContent("signed-out");
    });

    it("is signed out and not configured without a client", () => {
        render(
            <AuthProvider client={null}>
                <Probe />
            </AuthProvider>
        );

        expect(screen.getByTestId("status")).toHaveTextContent("signed-out");
    });

    it("lends the current access token to the API layer, and takes it back on unmount", async () => {
        const { client } = fakeClient(SESSION);
        const { unmount } = render(
            <AuthProvider client={client}>
                <Probe />
            </AuthProvider>
        );
        await screen.findByText("signed-in");

        expect(await getAccessToken()).toBe("token-123");

        unmount();
        expect(await getAccessToken()).toBeNull();
    });

    it("passes credentials to Supabase and surfaces its error message", async () => {
        const user = userEvent.setup();
        const { client, auth } = fakeClient(null);
        auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
        render(
            <AuthProvider client={client}>
                <Probe />
            </AuthProvider>
        );
        await screen.findByText("signed-out");

        await user.click(screen.getByText("in"));

        expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "a@b.co", password: "pw" });
        await act(async () => {});
        expect(document.title).toBe("Invalid login credentials");
    });

    it("reports that a sign-up needs email confirmation when no session comes back", async () => {
        const user = userEvent.setup();
        const { client } = fakeClient(null);
        render(
            <AuthProvider client={client}>
                <Probe />
            </AuthProvider>
        );
        await screen.findByText("signed-out");

        await user.click(screen.getByText("up"));
        await act(async () => {});

        expect(document.title).toBe("true");
    });

    it("signs out through Supabase and unsubscribes on unmount", async () => {
        const user = userEvent.setup();
        const { client, auth, unsubscribe } = fakeClient(SESSION);
        const { unmount } = render(
            <AuthProvider client={client}>
                <Probe />
            </AuthProvider>
        );
        await screen.findByText("signed-in");

        await user.click(screen.getByText("out"));
        expect(auth.signOut).toHaveBeenCalled();

        unmount();
        expect(unsubscribe).toHaveBeenCalled();
    });
});
