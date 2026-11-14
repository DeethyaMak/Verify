import { Loader2 } from "lucide-react";

/**
 * Right-aligned status indicator for the Analysis stage (FE-05A), replacing
 * PrivacyBadge for the duration of the analysis (Scope Decision 5). Status
 * is communicated by text and an icon, not color alone, and uses the brand
 * accent used elsewhere for "current"/in-progress state (WorkflowStep)
 * rather than PrivacyBadge's success-green treatment.
 */
export function AnalysisStatusBadge() {
    return (
        <div
            data-testid="analysis-status-badge"
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-brand/40 bg-brand/10 px-3 py-1 text-xs font-medium text-brand"
        >
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            Analysis in progress
        </div>
    );
}
