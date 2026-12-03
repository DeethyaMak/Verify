import { CircleHelp, Eye, ShieldCheck } from "lucide-react";
import type { VerificationStatus } from "@/lib/api";
import { cn } from "@/lib/utils";

const STATUSES = {
    verified: {
        label: "Verified",
        meaning: "Confirmed by an automatic code check.",
        icon: ShieldCheck,
        className: "border-success/30 text-success",
    },
    review: {
        label: "Review",
        meaning: "Tied to real code, but the reasoning isn't checked.",
        icon: Eye,
        className: "border-warning/30 text-warning",
    },
    unverified: {
        label: "Unverified",
        meaning: "No supporting evidence recorded.",
        icon: CircleHelp,
        className: "border-line text-subtle",
    },
} satisfies Record<VerificationStatus, unknown>;

export const VERIFICATION_STATUSES = Object.entries(STATUSES).map(([id, status]) => ({
    id: id as VerificationStatus,
    ...status,
}));

/**
 * How well the backend could support one finding. It only displays the status it is given: nothing is shown for a
 * finding without one, and none is guessed here.
 */
export function VerificationChip({ status }: { status?: VerificationStatus }) {
    if (!status || !STATUSES[status]) return null;
    const { label, meaning, icon: Icon, className } = STATUSES[status];
    return (
        <span
            data-testid="verification-chip"
            title={meaning}
            className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs", className)}
        >
            <Icon className="size-3" aria-hidden="true" />
            {label}
        </span>
    );
}
