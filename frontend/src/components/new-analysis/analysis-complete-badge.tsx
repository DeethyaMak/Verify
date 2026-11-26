import { CheckCircle2 } from "lucide-react";

/**
 * Status indicator for the Results stage (FE-05D), replacing PrivacyBadge
 * once an analysis has finished. Styled like PrivacyBadge's success-tinted
 * pill (docs/issues/Verify — Results Dashboard.png), with status
 * communicated by text and an icon, not color alone.
 */
export function AnalysisCompleteBadge() {
    return (
        <div
            data-testid="analysis-complete-badge"
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1 text-xs font-medium text-success"
        >
            <CheckCircle2 className="size-3" aria-hidden="true" />
            Analysis complete
        </div>
    );
}
