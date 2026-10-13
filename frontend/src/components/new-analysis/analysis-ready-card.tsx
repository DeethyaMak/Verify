import { Button } from "@/components/ui/button";

export interface AnalysisReadyCardProps {
    isReady?: boolean;
    isLoading?: boolean;
    onAnalyze?: () => void;
}

/**
 * Sidebar card holding the analysis status row and the "Analyze code" CTA
 * (FE-04A placeholder footprint, now wired to the page's analysis action).
 */
export function AnalysisReadyCard({ isReady = false, isLoading = false, onAnalyze }: AnalysisReadyCardProps) {
    const status = isLoading
        ? "Analyzing… this can take a minute"
        : isReady
            ? "Ready to analyze"
            : "Add a file or paste code to begin";

    return (
        <section
            data-testid="analysis-ready-card"
            className="rounded-2xl border border-line bg-surface-raised p-5"
        >
            <div
                role="status"
                aria-live="polite"
                className="flex h-12 items-center rounded-lg border border-line px-3 text-sm text-muted-foreground"
            >
                {status}
            </div>
            <Button
                type="button"
                className="mt-4 h-12 w-full"
                disabled={!isReady || isLoading}
                aria-busy={isLoading}
                onClick={onAnalyze}
            >
                {isLoading ? "Analyzing…" : "Analyze code"}
            </Button>
        </section>
    );
}
