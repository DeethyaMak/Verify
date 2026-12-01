import {
    StageStatusIcon,
    getStageStatusText,
    STAGE_STATUS_LABEL,
    type AnalysisStageStatus,
} from "@/components/new-analysis/analysis-stage";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AnalysisStageRowProps {
    name: string;
    description?: string;
    status: AnalysisStageStatus;
    duration?: string;
    /** Category-specific icon to use while `status` is `pending`. */
    icon?: LucideIcon;
}

// `running` and `pending` use text-brand-soft / text-muted-foreground
// rather than text-brand / text-subtle: those measured below the 4.5:1
// WCAG AA threshold for normal text against this row's dark background
// (see contrast note on NAME_TEXT_STYLES/DESCRIPTION_TEXT_STYLES below).
// Scoped to this component only — the underlying design tokens are
// shared app-wide and are left unchanged.
const STATUS_TEXT_STYLES: Record<AnalysisStageStatus, string> = {
    completed: "text-success",
    running: "font-medium text-brand-soft",
    queued: "font-medium text-brand-soft",
    pending: "text-muted-foreground",
    failed: "font-medium text-destructive",
    cancelled: "text-muted-foreground",
};

// Running/queued stages get a small colored dot before their trailing
// status text (matches design reference screenshot). Decorative only —
// the visible "Running"/"Queued" text already conveys state, so the dot
// is aria-hidden and never the sole signal.
const STATUS_DOT_STYLES: Partial<Record<AnalysisStageStatus, string>> = {
    running: "bg-brand",
    queued: "bg-brand-soft",
};

// Each row is its own outlined box; running/queued stages get a purple-ish
// highlighted background + border so in-progress/upcoming stages stand out
// from completed/pending ones (matches design reference screenshot).
const ROW_CONTAINER_STYLES: Record<AnalysisStageStatus, string> = {
    completed: "border-line bg-surface",
    running: "border-brand/40 bg-brand/10",
    queued: "border-brand/30 bg-brand/10",
    pending: "border-line/60 bg-surface",
    failed: "border-destructive/30 bg-destructive/10",
    cancelled: "border-line/60 bg-surface",
};

// Each icon sits inside its own small circular outlined chip, colored to
// match the row's status (matches design reference screenshot).
const ICON_CHIP_STYLES: Record<AnalysisStageStatus, string> = {
    completed: "border-success/30 bg-success/10 text-success",
    running: "border-brand/40 bg-brand/15 text-brand",
    queued: "border-brand/30 bg-brand/10 text-brand-soft",
    pending: "border-line text-subtle",
    failed: "border-destructive/30 bg-destructive/10 text-destructive",
    cancelled: "border-line text-subtle",
};

// Pending stages render their name/description in a dimmer grey than the
// other statuses, reinforcing that they haven't started yet.
//
// Contrast note: `text-subtle` (#707d93) on this row's `bg-surface`
// (#101622) measures ~4.35:1, just under the 4.5:1 WCAG AA threshold for
// normal-size text. `text-muted-foreground` (#a8b2c5) is the nearest
// existing lighter neutral token and measures ~8.49:1, while still
// reading dimmer than the bright `text-foreground` used by the other
// statuses' name text — so pending stages remain visually distinct
// without failing AA. Scoped to this component only; the shared
// `--text-subtle` token is unchanged.
const NAME_TEXT_STYLES: Record<AnalysisStageStatus, string> = {
    completed: "text-foreground",
    running: "text-foreground",
    queued: "text-foreground",
    pending: "text-muted-foreground",
    failed: "text-foreground",
    cancelled: "text-muted-foreground",
};

const DESCRIPTION_TEXT_STYLES: Record<AnalysisStageStatus, string> = {
    completed: "text-muted-foreground",
    running: "text-muted-foreground",
    queued: "text-muted-foreground",
    pending: "text-muted-foreground",
    failed: "text-muted-foreground",
    cancelled: "text-muted-foreground",
};

/**
 * A single stage row in the Analysis Stage Progress Experience (FE-05B).
 * Pairs a leading, aria-hidden state icon with visible trailing text
 * (`getStageStatusText`) so state is never communicated by icon/color
 * alone. The description is truncated rather than left to overflow so long
 * caller-supplied copy stays contained within the row.
 */
export function AnalysisStageRow({ name, description, status, duration, icon }: AnalysisStageRowProps) {
    const visibleText = getStageStatusText({ status, duration });
    const needsAccessibleStatusLabel = status === "completed" && visibleText !== STAGE_STATUS_LABEL.completed;

    return (
        <li
            data-testid="analysis-stage-row"
            data-status={status}
            className={cn(
                "flex items-center justify-between gap-3 rounded-xl border p-3",
                ROW_CONTAINER_STYLES[status]
            )}
        >
            <div className="flex min-w-0 items-center gap-3">
                <span
                    className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-lg border",
                        ICON_CHIP_STYLES[status]
                    )}
                >
                    <StageStatusIcon status={status} pendingIcon={icon} />
                </span>
                <div className="min-w-0">
                    <p className={cn("truncate text-sm font-medium", NAME_TEXT_STYLES[status])}>{name}</p>
                    {description ? (
                        <p
                            data-testid="analysis-stage-row-description"
                            className={cn("truncate text-xs", DESCRIPTION_TEXT_STYLES[status])}
                        >
                            {description}
                        </p>
                    ) : null}
                </div>
            </div>
            <span className={cn("flex shrink-0 items-center gap-1.5 text-xs tabular-nums", STATUS_TEXT_STYLES[status])}>
                {STATUS_DOT_STYLES[status] ? (
                    <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", STATUS_DOT_STYLES[status])} />
                ) : null}
                {visibleText}
                {needsAccessibleStatusLabel ? (
                    <span className="sr-only"> ({STAGE_STATUS_LABEL.completed})</span>
                ) : null}
            </span>
        </li>
    );
}
