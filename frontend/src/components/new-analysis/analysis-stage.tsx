import { Check, Circle, Loader2 } from "lucide-react";

/**
 * Shared stage-state primitives for the Analysis Stage Progress Experience
 * (FE-05B). These are standalone presentational building blocks — no
 * backend wiring, timers, or simulated transitions (see FE-05B
 * Clarification 1). `AnalysisStage.duration` is a caller-supplied,
 * pre-formatted string (e.g. "12.4s") rather than a raw number, so this
 * module never performs its own duration formatting/math.
 */
export type AnalysisStageStatus = "completed" | "running" | "queued" | "pending";

export interface AnalysisStage {
    id: string;
    name: string;
    status: AnalysisStageStatus;
    description?: string;
    duration?: string;
}

export const STAGE_STATUS_LABEL: Record<AnalysisStageStatus, string> = {
    completed: "Completed",
    running: "Running",
    queued: "Queued",
    pending: "Pending",
};

/**
 * Trailing status text for a stage row. A completed stage's supplied
 * `duration` takes precedence (e.g. "12.4s"), falling back to the
 * "Completed" label when no duration was supplied so a missing/unknown
 * duration never leaves the trailing slot blank. Every other status always
 * shows its status label — a stray `duration` value is ignored for
 * non-completed stages since the design only shows a duration once a stage
 * has finished.
 */
export function getStageStatusText(stage: Pick<AnalysisStage, "status" | "duration">): string {
    if (stage.status === "completed") {
        return stage.duration ?? STAGE_STATUS_LABEL.completed;
    }
    return STAGE_STATUS_LABEL[stage.status];
}

export interface StageStatusIconProps {
    status: AnalysisStageStatus;
}

/**
 * Renders the leading state icon for a stage row. Every icon is
 * `aria-hidden` because status is always paired with visible text
 * (`getStageStatusText`/`STAGE_STATUS_LABEL`) so state is never
 * communicated by icon/color alone. `pending` intentionally renders no
 * icon, matching the design (blank leading column).
 */
export function StageStatusIcon({ status }: StageStatusIconProps) {
    switch (status) {
        case "completed":
            return (
                <Check
                    data-testid="stage-status-icon-completed"
                    className="size-4 text-brand"
                    aria-hidden="true"
                />
            );
        case "running":
            return (
                <Loader2
                    data-testid="stage-status-icon-running"
                    className="size-4 animate-spin text-brand"
                    aria-hidden="true"
                />
            );
        case "queued":
            return (
                <Circle
                    data-testid="stage-status-icon-queued"
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                />
            );
        case "pending":
        default:
            return null;
    }
}
