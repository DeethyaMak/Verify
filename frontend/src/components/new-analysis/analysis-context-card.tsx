export interface AnalysisContextCardProps {
    /** Caller-supplied (FE-05C Clarification 4). Falls back to "Not specified" when empty, matching the existing AnalysisPage pattern. */
    project?: string;
    framework?: string;
    startedAt: Date;
    /** Omitted entirely when unavailable rather than shown as a placeholder. */
    estimatedRemaining?: string;
    /** Whether the analysis this estimate belongs to is still actively running. Defaults to true. When false (e.g. cancelled/failed), the value loses the in-progress purple accent since there's no live progress left to imply. */
    isLive?: boolean;
}

/**
 * Content for the Analysis Context sidebar slot (FE-05A's
 * AnalysisProgressLayout already owns the surrounding card chrome/heading —
 * FE-05C Clarification 1). Distinct from the New Analysis page's editable
 * `ProjectContextCard` — this is a read-only summary shown while an analysis
 * is running. Values are caller-supplied; this component does not carry
 * state from New Analysis itself (FE-05C subtask 3).
 */
export function AnalysisContextCard({ project, framework, startedAt, estimatedRemaining, isLive = true }: AnalysisContextCardProps) {
    return (
        <dl data-testid="analysis-context-content" className="flex flex-col gap-2 text-sm">
            <div className="flex items-center justify-between gap-2">
                <dt className="text-subtle">Project</dt>
                <dd className="font-medium text-foreground">{project?.trim() || "Not specified"}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
                <dt className="text-subtle">Framework</dt>
                <dd className="font-medium text-foreground">{framework?.trim() || "Not specified"}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
                <dt className="text-subtle">Started</dt>
                <dd className="font-medium text-foreground">{startedAt.toLocaleTimeString()}</dd>
            </div>
            {estimatedRemaining ? (
                <div className="flex items-center justify-between gap-2">
                    <dt className="text-subtle">Estimated remaining</dt>
                    <dd className={`font-medium ${isLive ? "text-brand-soft" : "text-foreground"}`}>{estimatedRemaining}</dd>
                </div>
            ) : null}
        </dl>
    );
}
