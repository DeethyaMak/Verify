import { Ban, Check, Circle, Loader2, X, type LucideIcon } from "lucide-react";

/**
 * Shared stage-state primitives for the Analysis Stage Progress Experience
 * (FE-05B). These are standalone presentational building blocks — no
 * backend wiring, timers, or simulated transitions (see FE-05B
 * Clarification 1). `AnalysisStage.duration` is a caller-supplied,
 * pre-formatted string (e.g. "12.4s") rather than a raw number, so this
 * module never performs its own duration formatting/math.
 */
export type AnalysisStageStatus = "completed" | "running" | "queued" | "pending" | "failed" | "cancelled";

export interface AnalysisStage {
    id: string;
    name: string;
    status: AnalysisStageStatus;
    description?: string;
    duration?: string;
    /**
     * Category-specific icon shown while this stage is `pending`, before it
     * has its own progress (spinner) or outcome (checkmark) icon. Falls
     * back to a generic circle when omitted.
     */
    icon?: LucideIcon;
}

export const STAGE_STATUS_LABEL: Record<AnalysisStageStatus, string> = {
    completed: "Completed",
    running: "Running",
    queued: "Queued",
    pending: "Pending",
    failed: "Failed",
    cancelled: "Cancelled",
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
    /** Category-specific icon to use while `status` is `pending`. */
    pendingIcon?: LucideIcon;
}

/**
 * Renders the leading state icon for a stage row. Every icon is
 * `aria-hidden` because status is always paired with visible text
 * (`getStageStatusText`/`STAGE_STATUS_LABEL`) so state is never
 * communicated by icon/color alone. A stage's icon progresses from its own
 * static `pending` icon (category-specific via `pendingIcon`, falling back
 * to a generic circle), to the shared spinning wheel for `queued`/
 * `running`, to the green `completed` checkmark as it finishes.
 */
export function StageStatusIcon({ status, pendingIcon }: StageStatusIconProps) {
    switch (status) {
        case "completed":
            return (
                <Check
                    data-testid="stage-status-icon-completed"
                    className="size-4 text-success"
                    aria-hidden="true"
                />
            );
        case "failed":
            return <X data-testid="stage-status-icon-failed" className="size-4 text-destructive" aria-hidden="true" />;
        case "cancelled":
            return <Ban data-testid="stage-status-icon-cancelled" className="size-4 text-subtle" aria-hidden="true" />;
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
                <Loader2
                    data-testid="stage-status-icon-queued"
                    className="size-4 animate-spin text-brand-soft"
                    aria-hidden="true"
                />
            );
        case "pending":
        default: {
            const PendingIcon = pendingIcon ?? Circle;
            return (
                <PendingIcon
                    data-testid="stage-status-icon-pending"
                    className="size-4 text-subtle"
                    aria-hidden="true"
                />
            );
        }
    }
}
