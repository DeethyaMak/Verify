import { AnalysisContextCard } from "@/components/new-analysis/analysis-context-card";
import { CancelAnalysisButton } from "@/components/new-analysis/cancel-analysis-button";
import { LiveSignalsCard, type LiveSignalsMetrics } from "@/components/new-analysis/live-signals-card";

export type LiveAnalysisStatus = "running" | "cancelled" | "failed";

const STATUS_BADGE_STYLES: Record<LiveAnalysisStatus, { label: string; textClass: string; dotClass: string }> = {
    running: { label: "LIVE", textClass: "text-success", dotClass: "bg-success" },
    cancelled: { label: "CANCELLED", textClass: "text-subtle", dotClass: "bg-subtle" },
    failed: { label: "FAILED", textClass: "text-destructive", dotClass: "bg-destructive" },
};

export interface LiveAnalysisSidebarProps {
    metrics?: LiveSignalsMetrics;
    trace?: string;
    project?: string;
    framework?: string;
    startedAt: Date;
    estimatedRemaining?: string;
    onCancel: () => void;
    isCancelling?: boolean;
    status?: LiveAnalysisStatus;
}

/**
 * Standalone composition of LiveSignalsCard, AnalysisContextCard, and
 * CancelAnalysisButton (FE-05C subtask 5), demonstrating the three pieces
 * stacked with consistent vertical spacing. Not wired into analysis-page.tsx
 * or AnalysisProgressLayout in this ticket (FE-05C Clarification 2) — the
 * Live Signals and Analysis Context sections own their own card chrome since
 * they aren't nested inside AnalysisProgressLayout's existing slots. The
 * Cancel area is rendered unwrapped (subtask 8), matching the reference
 * screenshot where the button and its note sit directly on the sidebar
 * without a surrounding card. The Live Signals card is omitted entirely when
 * no metrics or trace are supplied, matching AnalysisProgressLayout's
 * existing treatment of optional live signals.
 *
 * The Live Signals heading carries a status badge (subtask 6): green "LIVE"
 * while the analysis is actively running (the default), and a non-green
 * "CANCELLED"/"FAILED" badge once the analysis stops being live, so the
 * dot's color never implies progress that isn't happening.
 */
export function LiveAnalysisSidebar({
    metrics,
    trace,
    project,
    framework,
    startedAt,
    estimatedRemaining,
    onCancel,
    isCancelling,
    status = "running",
}: LiveAnalysisSidebarProps) {
    const badge = STATUS_BADGE_STYLES[status];

    return (
        <div className="flex flex-col gap-4">
            {metrics || trace ? (
                <section className="rounded-2xl border border-line bg-surface-raised p-5">
                    <div className="flex items-center justify-between">
                        <h2 className="text-[17px] font-medium text-foreground">Live Signals</h2>
                        <span
                            data-testid="live-signals-badge"
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${badge.textClass}`}
                        >
                            <span
                                aria-hidden="true"
                                data-testid="live-signals-badge-dot"
                                className={`size-1.5 rounded-full ${badge.dotClass}`}
                            />
                            {badge.label}
                        </span>
                    </div>
                    <div className="mt-4">
                        <LiveSignalsCard metrics={metrics} trace={trace} />
                    </div>
                </section>
            ) : null}

            <section className="rounded-2xl border border-line bg-surface-raised p-5">
                <h2 className="text-[17px] font-medium text-foreground">Analysis Context</h2>
                <div className="mt-4">
                    <AnalysisContextCard
                        project={project}
                        framework={framework}
                        startedAt={startedAt}
                        estimatedRemaining={estimatedRemaining}
                        isLive={status === "running"}
                    />
                </div>
            </section>

            <CancelAnalysisButton onCancel={onCancel} isCancelling={isCancelling} />
        </div>
    );
}
