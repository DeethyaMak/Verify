import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ShieldCheck } from "lucide-react";

import { useAuth } from "@/components/auth/auth-context";
import { Button } from "@/components/ui/button";

const MIN_PASSWORD_LENGTH = 6; // Supabase's default minimum

type Mode = "sign-in" | "sign-up";

/** Email and password sign-in / account creation. Sends the user back to the page they came from. */
export function LoginPage() {
    const { status, configured, signIn, signUp } = useAuth();
    const location = useLocation();
    const [mode, setMode] = useState<Mode>("sign-in");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const destination = (location.state as { from?: string } | null)?.from ?? "/new-analysis";
    if (status === "signed-in") {
        return <Navigate to={destination} replace />;
    }

    const isSignUp = mode === "sign-up";

    const handleSubmit = async (event: FormEvent) => {
        event.preventDefault();
        setError(null);
        setNotice(null);
        if (isSignUp && password.length < MIN_PASSWORD_LENGTH) {
            setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for the password.`);
            return;
        }
        setBusy(true);
        try {
            if (isSignUp) {
                const { needsConfirmation } = await signUp(email.trim(), password);
                if (needsConfirmation) {
                    setNotice("Check your email to confirm your address, then sign in.");
                    setMode("sign-in");
                    setPassword("");
                }
                // Otherwise the new session arrives through the auth provider and this page redirects.
            } else {
                await signIn(email.trim(), password);
            }
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Something went wrong.");
        } finally {
            setBusy(false);
        }
    };

    const switchMode = () => {
        setMode(isSignUp ? "sign-in" : "sign-up");
        setError(null);
        setNotice(null);
    };

    return (
        <div data-testid="login-page" className="flex min-h-screen items-center justify-center px-4 py-8">
            <div className="flex w-full max-w-sm flex-col gap-6">
                <div className="flex items-center gap-2.5">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-brand text-white">
                        <ShieldCheck className="size-5" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold tracking-wide text-foreground">VERIFY</span>
                </div>

                <div className="flex flex-col gap-1">
                    <h1 className="text-xl font-medium text-foreground">
                        {isSignUp ? "Create an account" : "Sign in"}
                    </h1>
                    <p className="text-sm text-subtle">Sign in to save your analyses and see them again later.</p>
                </div>

                {!configured && (
                    <p role="alert" className="text-sm text-destructive">
                        Sign-in is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY and restart the
                        dev server.
                    </p>
                )}

                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="auth-email" className="text-sm font-medium text-muted-foreground">
                            Email
                        </label>
                        <input
                            id="auth-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            className="h-10 w-full rounded-md border border-line bg-surface-raised px-3 text-sm text-foreground outline-none placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-brand"
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="auth-password" className="text-sm font-medium text-muted-foreground">
                            Password
                        </label>
                        <input
                            id="auth-password"
                            type="password"
                            autoComplete={isSignUp ? "new-password" : "current-password"}
                            required
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            className="h-10 w-full rounded-md border border-line bg-surface-raised px-3 text-sm text-foreground outline-none placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-brand"
                        />
                    </div>

                    {error && (
                        <p role="alert" className="text-sm text-destructive">
                            {error}
                        </p>
                    )}
                    {notice && (
                        <p role="status" className="text-sm text-foreground">
                            {notice}
                        </p>
                    )}

                    <Button type="submit" disabled={busy || !configured}>
                        {busy ? "Please wait…" : isSignUp ? "Create account" : "Sign in"}
                    </Button>
                </form>

                <p className="text-sm text-subtle">
                    {isSignUp ? "Already have an account?" : "New to Verify?"}{" "}
                    <button type="button" onClick={switchMode} className="text-brand underline-offset-4 hover:underline">
                        {isSignUp ? "Sign in" : "Create an account"}
                    </button>
                </p>
            </div>
        </div>
    );
}
