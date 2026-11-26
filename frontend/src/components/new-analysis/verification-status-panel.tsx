import { ShieldCheck } from "lucide-react";

interface VerificationStat {
    label: string;
    value: number;
    valueClassName: string;
}

const STATS: VerificationStat[] = [
    { label: "Verified", value: 18, valueClassName: "text-success" },
    { label: "Review", value: 4, valueClassName: "text-warning" },
    { label: "Unverified", value: 2, valueClassName: "text-foreground" },
];

/**
 * Static placeholder panel (FE-05D Subtask 5) matching
 * docs/issues/Verify — Results Dashboard.png. There is no real
 * verification-status data/logic yet (see ticket Out of Scope) — the
 * counts below are fixed sample data, and the panel says so explicitly
 * so it can't be mistaken for a live result.
 */
export function VerificationStatusPanel() {
    return (
        <section
            aria-labelledby="verification-status-heading"
            className="flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4"
        >
            <div className="flex items-center justify-between gap-3">
                <h2 id="verification-status-heading" className="text-base font-medium text-foreground">
                    Verification status
                </h2>
                <ShieldCheck className="size-4 text-success" aria-hidden="true" />
            </div>
            <div className="grid grid-cols-3 gap-2">
                {STATS.map((stat) => (
                    <div
                        key={stat.label}
                        className="flex flex-col items-center gap-1 rounded-md border border-line bg-surface px-2 py-3 text-center"
                    >
                        <p className={`text-2xl font-semibold ${stat.valueClassName}`}>{stat.value}</p>
                        <p className="text-xs text-subtle">{stat.label}</p>
                    </div>
                ))}
            </div>
            <p className="text-xs text-subtle">
                Preview data only, not yet connected to real verification results. Verification combines
                deterministic evidence with AI reasoning confidence.
            </p>
        </section>
    );
}
