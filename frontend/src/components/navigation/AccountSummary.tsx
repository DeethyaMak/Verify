import { cn } from "@/lib/utils";
import { PLACEHOLDER_ACCOUNT } from "@/components/navigation/placeholderAccount";

export interface AccountSummaryProps {
    /** Additional classes applied to the outer container (e.g. divider/spacing). */
    className?: string;
    /** Test id for the outer container. Defaults to the desktop sidebar's id. */
    "data-testid"?: string;
}

/**
 * Static, presentation-only account summary. Shared by the desktop
 * sidebar and the narrow-screen navigation drawer so both always display
 * the same placeholder account information (FE-NAV-01 responsive
 * clarifications, #9). No logout/profile-menu behavior yet.
 */
export function AccountSummary({ className, "data-testid": dataTestId = "sidebar-account-summary" }: AccountSummaryProps) {
    return (
        <div data-testid={dataTestId} className={cn("flex items-center gap-2.5", className)}>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand/20 text-xs font-medium text-brand-soft">
                {PLACEHOLDER_ACCOUNT.initials}
            </span>
            <span className="flex flex-col leading-tight">
                <span className="text-sm font-medium text-foreground">{PLACEHOLDER_ACCOUNT.name}</span>
                <span className="text-xs text-subtle">{PLACEHOLDER_ACCOUNT.subtitle}</span>
            </span>
        </div>
    );
}
