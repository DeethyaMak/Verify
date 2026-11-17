import { AnalysisProgressBar } from "@/components/new-analysis/analysis-progress-bar";
import { AnalysisStageList } from "@/components/new-analysis/analysis-stage-list";
import type { AnalysisStage } from "@/components/new-analysis/analysis-stage";

export interface AnalysisProgressCardProps {
    /** e.g. "Deep analysis" */
    label: string;
    /** Caller-supplied percentage (0-100), not derived from stage data (FE-05B Clarification 2). */
    progressPercent: number;
    stages: AnalysisStage[];
}

/**
 * Connects the Analysis Stage Progress Experience's presentational pieces
 * (FE-05B subtask 5) to a supplied progress model: a label, a
 * caller-supplied `progressPercent`, and the stage array. "X of Y stages
 * underway" is derived from the stages themselves — a simple summary of
 * already-known statuses (non-`pending`), not a fabricated estimate
 * (Clarification 3) — while the percentage itself always comes straight
 * from the `progressPercent` prop (Clarification 2).
 */
export function AnalysisProgressCard({ label, progressPercent, stages }: AnalysisProgressCardProps) {
    const underwayCount = stages.filter((stage) => stage.status !== "pending").length;

    return (
        <div data-testid="analysis-progress-card" className="rounded-2xl border border-line bg-surface-raised p-5">
            <div className="flex items-baseline justify-between gap-3">
                <div>
                    <p className="text-sm font-medium text-foreground">{label}</p>
                    <p className="text-xs text-muted-foreground">
                        {underwayCount} of {stages.length} stages underway
                    </p>
                </div>
                <p className="text-lg font-semibold tabular-nums text-brand">{progressPercent}%</p>
            </div>
            <div className="mt-3">
                <AnalysisProgressBar progressPercent={progressPercent} />
            </div>
            <div className="mt-4 border-t border-line pt-4">
                <AnalysisStageList stages={stages} />
            </div>
        </div>
    );
}
