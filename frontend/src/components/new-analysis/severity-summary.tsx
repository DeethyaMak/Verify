import { SeveritySummaryCard } from "@/components/new-analysis/severity-summary-card";
import { severityCounts, type AnalysisResult } from "@/lib/analysis";
import type { IssueSeverity } from "@/lib/api";

const SEVERITY_DESCRIPTION: Record<IssueSeverity, string> = {
    error: "Immediate remediation",
    warning: "Resolve before release",
    info: "Quality improvements",
};

const SEVERITIES: IssueSeverity[] = ["error", "warning", "info"];

export interface SeveritySummaryProps {
    result: AnalysisResult;
}

/**
 * Three severity summary cards (FE-05D), derived from the real
 * AnalysisResult rather than a frontend fixture (Severity Count
 * Validation): the project-wide breakdown when a project pass ran,
 * otherwise per-file issue counts.
 */
export function SeveritySummary({ result }: SeveritySummaryProps) {
    const counts = severityCounts(result);
    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SEVERITIES.map((severity) => (
                <SeveritySummaryCard
                    key={severity}
                    severity={severity}
                    count={counts[severity]}
                    description={SEVERITY_DESCRIPTION[severity]}
                />
            ))}
        </div>
    );
}
