import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";

import { AuthContext, SIGNED_OUT, type AuthValue } from "@/components/auth/auth-context";

export const TEST_USER = { id: "user-1", email: "alex@example.com", user_metadata: {} } as unknown as User;

export function signedIn(overrides: Partial<AuthValue> = {}): AuthValue {
    return { ...SIGNED_OUT, status: "signed-in", user: TEST_USER, configured: true, ...overrides };
}

export function signedOut(overrides: Partial<AuthValue> = {}): AuthValue {
    return { ...SIGNED_OUT, configured: true, ...overrides };
}

export function WithAuth({ value, children }: { value: AuthValue; children: ReactNode }) {
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
