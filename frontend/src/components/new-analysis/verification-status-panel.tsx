import { ShieldCheck } from "lucide-react";
import { VERIFICATION_STATUSES } from "@/components/new-analysis/verification-chip";
import type { VerificationCounts, VerificationStatus } from "@/lib/api";

const VALUE_CLASS: Record<VerificationStatus, string> = {
    verified: "text-success",
    review: "text-warning",
    unverified: "text-foreground",
};

export interface VerificationStatusPanelProps {
    /** The backend's totals (`verificationCounts`). Left out when the result has none. */
    counts?: VerificationCounts;
}

/** How many findings are verified, need review or are unverified (FE-05D layout, BE-RESULTS-03 data). */
export function VerificationStatusPanel({ counts }: VerificationStatusPanelProps) {
    return (
        <section
            aria-labelledby="verification-status-heading"
            data-testid="verification-status-panel"
            className="flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4"
        >
            <div className="flex items-center justify-between gap-3">
                <h2 id="verification-status-heading" className="text-base font-medium text-foreground">
                    Verification status
                </h2>
                <ShieldCheck className="size-4 text-success" aria-hidden="true" />
            </div>
            {counts ? (
                <>
                    <dl className="grid grid-cols-3 gap-2">
                        {VERIFICATION_STATUSES.map(({ id, label }) => (
                            <div
                                key={id}
                                data-testid={`verification-count-${id}`}
                                className="flex flex-col-reverse items-center gap-1 rounded-md border border-line bg-surface px-2 py-3 text-center"
                            >
                                <dt className="text-xs text-subtle">{label}</dt>
                                <dd className={`text-2xl font-semibold ${VALUE_CLASS[id]}`}>{counts[id]}</dd>
                            </div>
                        ))}
                    </dl>
                    <ul className="flex flex-col gap-1 text-xs text-subtle">
                        {VERIFICATION_STATUSES.map(({ id, label, meaning }) => (
                            <li key={id}>
                                <span className="text-foreground">{label}:</span> {meaning}
                            </li>
                        ))}
                    </ul>
                </>
            ) : (
                <p className="text-sm text-subtle">Verification status isn&apos;t available for this result.</p>
            )}
        </section>
    );
}
