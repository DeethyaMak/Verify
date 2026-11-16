import {
    StageStatusIcon,
    getStageStatusText,
    STAGE_STATUS_LABEL,
    type AnalysisStageStatus,
} from "@/components/new-analysis/analysis-stage";
import { cn } from "@/lib/utils";

export interface AnalysisStageRowProps {
    name: string;
    description?: string;
    status: AnalysisStageStatus;
    duration?: string;
}

const STATUS_TEXT_STYLES: Record<AnalysisStageStatus, string> = {
    completed: "text-foreground",
    running: "font-medium text-brand",
    queued: "text-muted-foreground",
    pending: "text-subtle",
};

/**
 * A single stage row in the Analysis Stage Progress Experience (FE-05B).
 * Pairs a leading, aria-hidden state icon with visible trailing text
 * (`getStageStatusText`) so state is never communicated by icon/color
 * alone. The description is truncated rather than left to overflow so long
 * caller-supplied copy stays contained within the row.
 */
export function AnalysisStageRow({ name, description, status, duration }: AnalysisStageRowProps) {
    const visibleText = getStageStatusText({ status, duration });
    const needsAccessibleStatusLabel = status === "completed" && visibleText !== STAGE_STATUS_LABEL.completed;

    return (
        <li
            data-testid="analysis-stage-row"
            data-status={status}
            className="flex items-center justify-between gap-3 py-2"
        >
            <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-4 shrink-0 items-center justify-center">
                    <StageStatusIcon status={status} />
                </span>
                <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{name}</p>
                    {description ? (
                        <p
                            data-testid="analysis-stage-row-description"
                            className="truncate text-xs text-muted-foreground"
                        >
                            {description}
                        </p>
                    ) : null}
                </div>
            </div>
            <span className={cn("shrink-0 text-xs tabular-nums", STATUS_TEXT_STYLES[status])}>
                {visibleText}
                {needsAccessibleStatusLabel ? (
                    <span className="sr-only"> ({STAGE_STATUS_LABEL.completed})</span>
                ) : null}
            </span>
        </li>
    );
}
