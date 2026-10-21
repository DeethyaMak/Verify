import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "@/components/auth/auth-context";

/** Layout route: shows its children only to signed-in users, and sends everyone else to /login. */
export function RequireAuth() {
    const { status } = useAuth();
    const location = useLocation();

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
