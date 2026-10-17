import { ArrowRight, CheckCircle2, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AnalysisInputMethod } from "@/components/new-analysis/input-method-tabs";

export interface AnalysisReadyCardProps {
    inputMethod?: AnalysisInputMethod;
    isReady?: boolean;
    lineCount?: number;
    fileCount?: number;
    isSubmitting?: boolean;
    onAnalyze?: () => void;
}

interface AnalysisReadyStatusProps {
    inputMethod: AnalysisInputMethod;
    isReady: boolean;
    lineCount: number;
    fileCount: number;
}

export function AnalysisReadyStatus({
    inputMethod,
    isReady,
    lineCount,
    fileCount,
}: AnalysisReadyStatusProps) {
    const label = isReady
        ? inputMethod === "snippet" ? "Snippet ready" : "Ready to analyze"
        : inputMethod === "snippet" ? "Paste code to begin" : "Add files to begin";
    const detail = isReady
        ? inputMethod === "snippet"
            ? `${lineCount} ${lineCount === 1 ? "line" : "lines"} · estimated under 1 min`
            : `${fileCount} ${fileCount === 1 ? "file" : "files"} · estimated 1–2 min`
        : null;

    return (
        <div role="status" aria-live="polite" className="flex min-w-0 items-center gap-3">
            {isReady && (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
                    <CheckCircle2 aria-hidden="true" className="size-5" />
                </span>
            )}
            <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{label}</p>
                {detail && <p className="mt-0.5 text-xs text-subtle">{detail}</p>}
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
    lineCount = 0,
    fileCount = 0,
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
                lineCount={lineCount}
                fileCount={fileCount}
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
