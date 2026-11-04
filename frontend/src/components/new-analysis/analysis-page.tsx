import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getFilePath } from "@/components/code-file-upload/file-validation";
import { AnalysisStageLayout } from "@/components/new-analysis/analysis-stage-layout";
import { Button } from "@/components/ui/button";
import { describeDraft, type AnalysisDraft } from "@/lib/analysis";

export interface AnalysisPageProps {
    draft: AnalysisDraft;
    /** Set when the analysis failed; the page then offers retry or editing the input. */
    error: string | null;
    /** Set when `error` is the guest analysis cap (FE-NAV-03): offers a sign-in link instead of
     * retry, since retrying would just hit the cap again. */
    capReached?: boolean;
    onCancel: () => void;
    onRetry: () => void;
}

/**
 * Analysis stage of the Input → Analysis → Results flow. Shows what is being
 * analyzed while the request is in flight. The backend reports no progress
 * yet, so the indicator is indeterminate and the elapsed time is the only
 * live signal.
 */
export function AnalysisPage({ draft, error, capReached, onCancel, onRetry }: AnalysisPageProps) {
    const [elapsedSeconds, setElapsedSeconds] = useState(0);

    useEffect(() => {
        if (error) {
            return;
        }
        const timer = window.setInterval(() => setElapsedSeconds((seconds) => seconds + 1), 1000);
        return () => window.clearInterval(timer);
    }, [error]);

    return (
        <AnalysisStageLayout
            currentStep="analysis"
            title={error ? "Analysis failed" : "Analyzing your code"}
            subtitle={
                error
                    ? "Your input is preserved. Try again, or go back and edit it."
                    : "Verify is mapping risks and quality signals. This can take up to a minute."
            }
        >
            <section
                data-testid="analysis-progress"
                className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6"
            >
                <div className="text-sm text-muted-foreground">{describeDraft(draft)}</div>
                {draft.source === "files" && draft.files.length > 1 ? (
                    <ul aria-label="Files being analyzed" className="flex flex-col gap-1">
                        {draft.files.map((file) => (
                            <li key={getFilePath(file)} className="break-all font-mono text-xs text-subtle">
                                {getFilePath(file)}
                            </li>
                        ))}
                    </ul>
                ) : null}

                {error ? (
                    <div
                        role="alert"
                        data-testid="analysis-error"
                        className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
                    >
                        {error}
                    </div>
                ) : (
                    <>
                        <div
                            role="progressbar"
                            aria-label="Analysis in progress"
                            className="h-1.5 w-full overflow-hidden rounded-full bg-surface-strong"
                        >
                            <div className="h-full w-1/3 animate-pulse rounded-full bg-brand" />
                        </div>
                        <div role="status" className="text-xs text-subtle">
                            Analyzing… {elapsedSeconds}s elapsed
                        </div>
                    </>
                )}

                <div className="flex gap-3">
                    {error ? (
                        capReached ? (
                            <Button asChild>
                                <Link to="/login">Sign in to continue</Link>
                            </Button>
                        ) : (
                            <Button onClick={onRetry}>Try again</Button>
                        )
                    ) : null}
                    <Button variant="outline" onClick={onCancel}>
                        {error ? "Edit input" : "Cancel"}
                    </Button>
                </div>
            </section>
        </AnalysisStageLayout>
    );
}
