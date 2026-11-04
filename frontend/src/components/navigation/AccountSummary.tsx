import { Link } from "react-router-dom";

import { useAuth } from "@/components/auth/auth-context";
import { AccountMenu } from "@/components/navigation/AccountMenu";
import { Button } from "@/components/ui/button";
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
            <div data-testid={dataTestId} className={cn("flex flex-col gap-2", className)}>
                {status === "signed-out" && (
                    <Button asChild className="w-full">
                        <Link to="/login">Sign in</Link>
                    </Button>
                )}
            </div>
        );
    }

    return <AccountMenu user={user} className={className} data-testid={dataTestId} />;
}