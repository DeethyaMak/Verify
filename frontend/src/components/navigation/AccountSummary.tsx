import { LogOut } from "lucide-react";
import { Link } from "react-router-dom";

import { displayName, useAuth } from "@/components/auth/auth-context";
import { cn } from "@/lib/utils";

export interface AccountSummaryProps {
    /** Additional classes applied to the outer container (e.g. divider/spacing). */
    className?: string;
    /** Test id for the outer container. Defaults to the desktop sidebar's id. */
    "data-testid"?: string;
}

function initialsOf(name: string): string {
    return name.slice(0, 2).toUpperCase();
}

/**
 * Account summary shared by the desktop sidebar and the narrow-screen navigation drawer so both
 * always show the same thing: the signed-in user with a sign-out button, or a link to sign in.
 */
export function AccountSummary({ className, "data-testid": dataTestId = "sidebar-account-summary" }: AccountSummaryProps) {
    const { status, user, signOut } = useAuth();

    if (status !== "signed-in" || !user) {
        return (
            <div data-testid={dataTestId} className={cn("flex items-center gap-2.5", className)}>
                <span className="flex flex-col leading-tight">
                    <span className="text-sm font-medium text-foreground">
                        {status === "loading" ? "Loading…" : "Not signed in"}
                    </span>
                    {status === "signed-out" && (
                        <Link to="/login" className="text-xs text-brand underline-offset-4 hover:underline">
                            Sign in
                        </Link>
                    )}
                </span>
            </div>
        );
    }

    const name = displayName(user);
    return (
        <div data-testid={dataTestId} className={cn("flex items-center gap-2.5", className)}>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand/20 text-xs font-medium text-brand-soft">
                {initialsOf(name)}
            </span>
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate text-sm font-medium text-foreground">{name}</span>
                <span className="truncate text-xs text-subtle">{user.email}</span>
            </span>
            <button
                type="button"
                aria-label="Sign out"
                onClick={() => void signOut()}
                className="rounded-md p-1.5 text-subtle outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand"
            >
                <LogOut className="size-4" aria-hidden="true" />
            </button>
        </div>
    );
}
