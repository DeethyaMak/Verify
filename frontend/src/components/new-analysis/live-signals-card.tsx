import { Share2 } from "lucide-react";

export interface LiveSignalsMetrics {
    filesIndexed?: { completed: number; total: number };
    linesInspected?: number;
    dataFlowPaths?: number;
    rulesEvaluated?: number;
}

export interface LiveSignalsCardProps {
    /** All fields optional and caller-supplied (FE-05C Clarification 4) — no computation or fabricated values. */
    metrics?: LiveSignalsMetrics;
    /** Optional technical trace line, e.g. "Tracing req.body.email → db.query()". Rendered in monospace. */
    trace?: string;
}

/**
 * Content for the Live Signals sidebar slot (FE-05A's AnalysisProgressLayout
 * already owns the surrounding card chrome/heading — FE-05C Clarification 1).
 * Renders only the metrics actually supplied; missing metrics are omitted
 * entirely rather than shown as placeholders (FE-05C subtask 1). The
 * optional `trace` line is rendered with monospace styling to distinguish
 * technical trace text from the labeled metrics (FE-05C subtask 2).
 */
export function LiveSignalsCard({ metrics, trace }: LiveSignalsCardProps) {
    const rows: { label: string; value: string }[] = [];

    if (metrics?.filesIndexed) {
        rows.push({
            label: "Files indexed",
            value: `${metrics.filesIndexed.completed} / ${metrics.filesIndexed.total}`,
        });
    }
    if (metrics?.linesInspected !== undefined) {
        rows.push({ label: "Lines inspected", value: metrics.linesInspected.toLocaleString() });
    }
    if (metrics?.dataFlowPaths !== undefined) {
        rows.push({ label: "Data-flow paths", value: metrics.dataFlowPaths.toLocaleString() });
    }
    if (metrics?.rulesEvaluated !== undefined) {
        rows.push({ label: "Rules evaluated", value: metrics.rulesEvaluated.toLocaleString() });
    }

    return (
        <div className="flex flex-col gap-3">
            <dl data-testid="live-signals-metrics" className="flex flex-col gap-2 text-sm">
                {rows.map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-2">
                        <dt className="text-subtle">{row.label}</dt>
                        <dd className="font-medium tabular-nums text-foreground">{row.value}</dd>
                    </div>
                ))}
            </dl>
            {trace ? (
                <p
                    data-testid="live-signals-trace"
                    className="flex items-center gap-2 border-t border-line pt-3 font-mono text-xs text-subtle"
                >
                    <Share2 aria-hidden="true" className="size-3.5 shrink-0 text-brand" />
                    <span className="truncate">{trace}</span>
                </p>
            ) : null}
        </div>
    );
}
