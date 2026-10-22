import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "@/components/auth/auth-context";

export interface RequireAuthProps {
    /**
     * When Supabase is not configured nobody can sign in, so sending people to /login would lock
     * them out of the whole app. With this set, an unconfigured app lets everyone through instead.
     */
    allowWhenUnconfigured?: boolean;
}

/** Layout route: shows its children only to signed-in users, and sends everyone else to /login. */
export function RequireAuth({ allowWhenUnconfigured = false }: RequireAuthProps) {
    const { status, configured } = useAuth();
    const location = useLocation();

    if (allowWhenUnconfigured && !configured) {
        return <Outlet />;
    }
    if (status === "loading") {
        return (
            <div data-testid="auth-loading" className="p-8 text-sm text-subtle">
                Loading…
            </div>
        );
    }
    if (status === "signed-out") {
        return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    }
    return <Outlet />;
}
