import { createContext, useContext } from "react";
import type { User } from "@supabase/supabase-js";

export type AuthStatus = "loading" | "signed-in" | "signed-out";

export interface AuthValue {
    status: AuthStatus;
    user: User | null;
    /** False when the Supabase env vars are missing: the app works, but nobody can sign in. */
    configured: boolean;
    /** Rejects with a readable message on bad credentials. */
    signIn: (email: string, password: string) => Promise<void>;
    /** `needsConfirmation` is true when Supabase wants the email address confirmed first. */
    signUp: (email: string, password: string) => Promise<{ needsConfirmation: boolean }>;
    signOut: () => Promise<void>;
    /** Saves the user's display name */
    updateDisplayName: (name: string) => Promise<void>;
}

const NOT_CONFIGURED = "Sign-in is not configured.";

/** What components see without an AuthProvider: signed out, with nothing to sign in to. */
export const SIGNED_OUT: AuthValue = {
    status: "signed-out",
    user: null,
    configured: false,
    signIn: async () => {
        throw new Error(NOT_CONFIGURED);
    },
    signUp: async () => {
        throw new Error(NOT_CONFIGURED);
    },
    signOut: async () => {},
    updateDisplayName: async () => {
        throw new Error(NOT_CONFIGURED);
    },    
};

export const AuthContext = createContext<AuthValue>(SIGNED_OUT);

export function useAuth(): AuthValue {
    return useContext(AuthContext);
}

/** Display name for the account summary: the profile name if there is one, else the email's first part. */
export function displayName(user: User): string {
    const named = user.user_metadata?.full_name ?? user.user_metadata?.name;
    if (typeof named === "string" && named.trim()) {
        return named.trim();
    }
    return (user.email ?? "Account").split("@")[0];
}
