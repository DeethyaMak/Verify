import { ArrowRight, CheckCircle2, Circle, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AnalysisInputMethod } from "@/components/new-analysis/input-method-tabs";
import { cn } from "@/lib/utils";

export interface AnalysisReadyCardProps {
    inputMethod?: AnalysisInputMethod;
    isReady?: boolean;
    fileCount?: number;
    /** Backend-computed duration label (e.g. "under 1 min"); null while loading, unavailable, or not ready. */
    estimateLabel?: string | null;
    isEstimating?: boolean;
    isSubmitting?: boolean;
    onAnalyze?: () => void;
}

interface AnalysisReadyStatusProps {
    inputMethod: AnalysisInputMethod;
    isReady: boolean;
    fileCount: number;
    estimateLabel: string | null;
    isEstimating: boolean;
}

export function AnalysisReadyStatus({
    inputMethod,
    isReady,
    fileCount,
    estimateLabel,
    isEstimating,
}: AnalysisReadyStatusProps) {
    const label = isReady
        ? inputMethod === "snippet" ? "Snippet ready" : "Ready to analyze"
        : "Awaiting input";
    const fileLabel = `${fileCount} ${fileCount === 1 ? "file" : "files"}`;
    // No fallback to a static estimate: while loading we say so, and on failure/unavailability
    // we just omit the estimate segment rather than show a stale/made-up number.
    const estimateSegment = isReady ? (isEstimating ? "Estimating…" : estimateLabel) : null;
    const detail = estimateSegment ? `${fileLabel} · ${estimateSegment}` : fileLabel;

    return (
        <div role="status" aria-live="polite" className="flex min-w-0 items-center gap-3">
            <span
                className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg",
                    isReady ? "bg-success/10 text-success" : "bg-muted text-subtle"
                )}
            >
                {isReady ? (
                    <CheckCircle2 aria-hidden="true" className="size-5" />
                ) : (
                    <Circle aria-hidden="true" className="size-5" />
                )}
            </span>
            <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{label}</p>
                <p className="mt-0.5 text-xs text-subtle">{detail}</p>
            </div>
        </div>
    );
}

interface AnalyzeCodeButtonProps {
    isReady: boolean;
    isSubmitting: boolean;
    onAnalyze?: () => void;
}

export function AnalyzeCodeButton({
    isReady,
    isSubmitting,
    onAnalyze,
}: AnalyzeCodeButtonProps) {
    return (
        <Button
            type="button"
            className="mt-4 h-11 w-full gap-2 rounded-xl bg-brand px-4 text-sm font-medium text-white shadow-[0_8px_20px_rgba(117,104,245,0.2)] hover:bg-brand/90 focus-visible:ring-brand"
            disabled={!isReady || isSubmitting}
            aria-busy={isSubmitting}
            onClick={onAnalyze}
        >
            {isSubmitting ? "Starting analysis…" : <>Analyze Code <ArrowRight aria-hidden="true" /></>}
        </Button>
    );
}

export function PrivacyNotice() {
    return (
        <p className="mt-3 flex items-center gap-1.5 text-[10px] leading-4 text-subtle">
            <LockKeyhole aria-hidden="true" className="size-3 shrink-0" />
            Encrypted in transit. Never used to train models.
        </p>
    );
}

export function AnalysisReadyCard({
    inputMethod = "upload",
    isReady = false,
    fileCount = 0,
    estimateLabel = null,
    isEstimating = false,
    isSubmitting = false,
    onAnalyze,
}: AnalysisReadyCardProps) {
    return (
        <section
            data-testid="analysis-ready-card"
            className="rounded-xl border border-line bg-surface-raised p-5"
        >
            <AnalysisReadyStatus
                inputMethod={inputMethod}
                isReady={isReady}
                fileCount={fileCount}
                estimateLabel={estimateLabel}
                isEstimating={isEstimating}
            />
            <AnalyzeCodeButton
                isReady={isReady}
                isSubmitting={isSubmitting}
                onAnalyze={onAnalyze}
            />
            <PrivacyNotice />
        </section>
    );
}
