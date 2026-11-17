import { AnalysisContextCard } from "@/components/new-analysis/analysis-context-card";
import { CancelAnalysisButton } from "@/components/new-analysis/cancel-analysis-button";
import { LiveSignalsCard, type LiveSignalsMetrics } from "@/components/new-analysis/live-signals-card";

export interface LiveAnalysisSidebarProps {
    metrics?: LiveSignalsMetrics;
    trace?: string;
    project?: string;
    framework?: string;
    startedAt: Date;
    estimatedRemaining?: string;
    onCancel: () => void;
    isCancelling?: boolean;
}

/**
 * Standalone composition of LiveSignalsCard, AnalysisContextCard, and
 * CancelAnalysisButton (FE-05C subtask 5), demonstrating the three pieces
 * stacked with consistent vertical spacing. Not wired into analysis-page.tsx
 * or AnalysisProgressLayout in this ticket (FE-05C Clarification 2) — this
 * component owns its own card chrome since it isn't nested inside
 * AnalysisProgressLayout's existing slots. The Live Signals card is omitted
 * entirely when no metrics or trace are supplied, matching
 * AnalysisProgressLayout's existing treatment of optional live signals.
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
}: LiveAnalysisSidebarProps) {
    return (
        <div className="flex flex-col gap-4">
            {metrics || trace ? (
                <section className="rounded-2xl border border-line bg-surface-raised p-5">
                    <h2 className="text-[17px] font-medium text-foreground">Live Signals</h2>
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
                    />
                </div>
            </section>

            <section className="rounded-2xl border border-line bg-surface-raised p-5">
                <CancelAnalysisButton onCancel={onCancel} isCancelling={isCancelling} />
            </section>
        </div>
    );
}
