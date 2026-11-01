import { Link } from "react-router-dom";

import { useAuth } from "@/components/auth/auth-context";
import { AccountMenu } from "@/components/navigation/AccountMenu";
import { cn } from "@/lib/utils";

export interface AccountSummaryProps {
    /** Additional classes applied to the outer container (e.g. divider/spacing). */
    className?: string;
    /** Test id for the outer container. Defaults to the desktop sidebar's id. */
    "data-testid"?: string;
}

/**
 * Account row shared by the desktop sidebar and the narrow-screen navigation drawer so both
 * always show the same thing: the signed-in user's account menu, or a link to sign in.
 */
export function AccountSummary({ className, "data-testid": dataTestId = "sidebar-account-summary" }: AccountSummaryProps) {
    const { status, user } = useAuth();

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

    return <AccountMenu user={user} className={className} data-testid={dataTestId} />;
}

