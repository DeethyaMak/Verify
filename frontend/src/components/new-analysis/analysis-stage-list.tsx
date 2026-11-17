import { AnalysisStageRow } from "@/components/new-analysis/analysis-stage-row";
import type { AnalysisStage } from "@/components/new-analysis/analysis-stage";

export interface AnalysisStageListProps {
    stages: AnalysisStage[];
}

/**
 * Renders the supplied stages as an ordered list of `AnalysisStageRow`s, in
 * whatever order the caller provides (FE-05B) — the list does not sort,
 * dedupe, or otherwise reinterpret the supplied stage data.
 */
export function AnalysisStageList({ stages }: AnalysisStageListProps) {
    return (
        <ol data-testid="analysis-stage-list" className="flex flex-col gap-2">
            {stages.map((stage) => (
                <AnalysisStageRow
                    key={stage.id}
                    name={stage.name}
                    description={stage.description}
                    status={stage.status}
                    duration={stage.duration}
                    icon={stage.icon}
                />
            ))}
        </ol>
    );
}
