import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export interface AnalysisProgressLayoutProps {
    progress: ReactNode;
    liveSignals?: ReactNode;
    analysisContext: ReactNode;
    onCancel: () => void;
    /** Overrides the default "Cancel analysis" label (e.g. "Edit input" once an error occurs). */
    cancelLabel?: string;
    /** Extra action rendered above the cancel button, e.g. "Try again" or a sign-in CTA on error. */
    secondaryAction?: ReactNode;
}

/**
 * Two-column shell for the Analysis stage (FE-05A). The left column holds
 * the existing progress content; the right column stacks optional sidebar
 * cards: Live Signals (omitted entirely when no real data is supplied, per
 * Scope Decision 2 — no fabricated metrics), Analysis Context, and a
 * dedicated Cancel Analysis action. Collapses to a single column below the
 * `lg` breakpoint, in the order Progress, Live Signals, Analysis Context,
 * Cancel Analysis (Scope Decision 7).
 */
export function AnalysisProgressLayout({
    progress,
    liveSignals,
    analysisContext,
    onCancel,
    cancelLabel = "Cancel analysis",
    secondaryAction,
}: AnalysisProgressLayoutProps) {
    return (
        <div
            data-testid="analysis-progress-layout"
            className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start"
        >
            <section
                data-testid="analysis-progress-card"
                className="rounded-2xl border border-line bg-surface-raised p-5"
            >
                <h2 className="text-[17px] font-medium text-foreground">Analysis Progress</h2>
                <div className="mt-4">{progress}</div>
            </section>

            <div className="flex flex-col gap-4">
                {liveSignals ? (
                    <section
                        data-testid="live-signals-card"
                        className="rounded-2xl border border-line bg-surface-raised p-5"
                    >
                        <h2 className="text-[17px] font-medium text-foreground">Live Signals</h2>
                        <div className="mt-4">{liveSignals}</div>
                    </section>
                ) : null}

                <section
                    data-testid="analysis-context-card"
                    className="rounded-2xl border border-line bg-surface-raised p-5"
                >
                    <h2 className="text-[17px] font-medium text-foreground">Analysis Context</h2>
                    <div className="mt-4">{analysisContext}</div>
                </section>

                <section
                    data-testid="cancel-analysis-card"
                    className="flex flex-col gap-3 rounded-2xl border border-line bg-surface-raised p-5"
                >
                    {secondaryAction}
                    <Button variant="outline" className="w-full" onClick={onCancel}>
                        {cancelLabel}
                    </Button>
                </section>
            </div>
        </div>
    );
}
