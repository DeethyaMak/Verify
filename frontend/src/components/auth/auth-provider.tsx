import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";

import { AuthContext, type AuthValue } from "@/components/auth/auth-context";
import { setAccessTokenGetter } from "@/lib/auth-token";

/** The slice of the Supabase client this provider uses. */
export type AuthClient = Pick<SupabaseClient, "auth">;

export interface AuthProviderProps {
    /** Null when Supabase is not configured. */
    client: AuthClient | null;
    children: ReactNode;
}

/**
 * Keeps the Supabase session in React state. The Supabase client stores the session in the
 * browser and refreshes the token itself; this follows its changes and lends the current access
 * token to lib/api.ts.
 */
export function AuthProvider({ client, children }: AuthProviderProps) {
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(client !== null);

    useEffect(() => {
        if (!client) {
            return;
        }
        let active = true;

        client.auth.getSession().then(({ data }) => {
            if (active) {
                setSession(data.session);
                setLoading(false);
            }
        });
        const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
            setSession(nextSession);
            setLoading(false);
        });

        setAccessTokenGetter(async () => (await client.auth.getSession()).data.session?.access_token ?? null);
        return () => {
            active = false;
            data.subscription.unsubscribe();
            setAccessTokenGetter(null);
        };
    }, [client]);

    const signIn = useCallback<AuthValue["signIn"]>(
        async (email, password) => {
            if (!client) {
                throw new Error("Sign-in is not configured.");
            }
            const { error } = await client.auth.signInWithPassword({ email, password });
            if (error) {
                throw new Error(error.message);
            }
        },
        [client]
    );

    const signUp = useCallback<AuthValue["signUp"]>(
        async (email, password) => {
            if (!client) {
                throw new Error("Sign-in is not configured.");
            }
            const { data, error } = await client.auth.signUp({ email, password });
            if (error) {
                throw new Error(error.message);
            }
            // With email confirmation on, Supabase creates the user but returns no session yet.
            return { needsConfirmation: data.session === null };
        },
        [client]
    );

    const signOut = useCallback<AuthValue["signOut"]>(async () => {
        await client?.auth.signOut();
    }, [client]);

    const updateDisplayName = useCallback<AuthValue["updateDisplayName"]>(
        async (name) => {
            if (!client) {
                throw new Error("Sign-in is not configured.");
            }
            // Save the name in Supabase. The sidebar already reads full_name, so it updates too.
            const { error } = await client.auth.updateUser({ data: { full_name: name } });
            if (error) {
                throw new Error(error.message);
            }
        },
        [client]
    );

    const value = useMemo<AuthValue>(
        () => ({
            status: loading ? "loading" : session ? "signed-in" : "signed-out",
            user: session?.user ?? null,
            configured: client !== null,
            signIn,
            signUp,
            signOut,
            updateDisplayName
        }),
        [client, loading, session, signIn, signUp, signOut, updateDisplayName,]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
