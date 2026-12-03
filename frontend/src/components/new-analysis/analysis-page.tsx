import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getFilePath } from "@/components/code-file-upload/file-validation";
import { AnalysisProgressBar } from "@/components/new-analysis/analysis-progress-bar";
import { AnalysisProgressLayout } from "@/components/new-analysis/analysis-progress-layout";
import { AnalysisStageLayout } from "@/components/new-analysis/analysis-stage-layout";
import { AnalysisStageList } from "@/components/new-analysis/analysis-stage-list";
import { AnalysisStatusBadge } from "@/components/new-analysis/analysis-status-badge";
import { LiveSignalsCard } from "@/components/new-analysis/live-signals-card";
import { Button } from "@/components/ui/button";
import { describeDraft, formatDuration, type AnalysisDraft } from "@/lib/analysis";
import { visibleStages } from "@/lib/analysis-job";
import type { AnalysisJob, AnalysisJobError } from "@/lib/api";

export interface AnalysisPageProps {
    draft: AnalysisDraft;
    /** Set when the analysis failed; the page then offers retry or editing the input. */
    error: string | null;
    /** Set when `error` is the guest analysis cap (FE-NAV-03): offers a sign-in link instead of
     * retry, since retrying would just hit the cap again. */
    capReached?: boolean;
    onCancel: () => void;
    onRetry: () => void;
    /**
     * Client-recorded time the current analysis attempt began. Owned by
     * AnalysisFlow (set on every `start()` call, including retries) so it
     * updates when the user retries, since AnalysisPage itself stays mounted
     * across a retry. Falls back to mount time when omitted, e.g. in
     * AnalysisPage's own isolated tests.
     */
    startedAt?: Date;
    /** The backend job's latest status; absent until the backend has answered. */
    job?: AnalysisJob | null;
    /** Whether the job belongs to an account, so its results will be saved to history. */
    signedIn?: boolean;
    /** True while a cancellation is on its way to the backend. */
    cancelling?: boolean;
    /** What happened to a cancellation that didn't go through. `tooLate` means trying again can't work. */
    cancelProblem?: { message: string; tooLate: boolean } | null;
    /** Why each file could not be reviewed, when that is why the analysis failed. */
    fileErrors?: AnalysisJobError["files"];
}

/**
 * Analysis stage of the Input → Analysis → Results flow. Shows what is being
 * analyzed and, once the backend has answered, the job's real progress. Until
 * then (a sleeping host can take a while) the indicator is indeterminate.
 */
export function AnalysisPage({
    draft,
    error,
    capReached,
    onCancel,
    onRetry,
    startedAt,
    job,
    signedIn = false,
    cancelling = false,
    cancelProblem,
    fileErrors,
}: AnalysisPageProps) {
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [fallbackStartedAt] = useState(() => new Date());
    const effectiveStartedAt = startedAt ?? fallbackStartedAt;

    useEffect(() => {
        if (error) {
            return;
        }
        const timer = window.setInterval(() => setElapsedSeconds((seconds) => seconds + 1), 1000);
        return () => window.clearInterval(timer);
    }, [error]);

    const projectName = draft.context.projectName.trim();
    const stages = job ? visibleStages(job, { source: draft.source, signedIn }) : [];
    const remaining = error ? undefined : job?.estimatedRemainingSeconds;
    // Per-file reasons are listed only when they say more than the message above them.
    const reasons = error && fileErrors?.some((reason) => reason.message !== error) ? fileErrors : [];

    return (
        <AnalysisStageLayout
            currentStep="analysis"
            title={error ? "Analysis failed" : projectName ? `Analyzing ${projectName}` : "Analyzing your code"}
            subtitle={
                error
                    ? "Your input is preserved. Try again, or go back and edit it."
                    : "Verify is mapping risks and quality signals. This can take up to a minute."
            }
            badge={error ? null : <AnalysisStatusBadge />}
        >
            <AnalysisProgressLayout
                onCancel={onCancel}
                cancelLabel={error ? "Edit input" : cancelling ? "Cancelling…" : "Cancel analysis"}
                cancelDisabled={!error && (cancelling || cancelProblem?.tooLate === true)}
                cancelNote={error ? undefined : "You can safely leave this page."}
                secondaryAction={
                    error ? (
                        capReached ? (
                            <Button asChild className="w-full">
                                <Link to="/login">Sign in to continue</Link>
                            </Button>
                        ) : (
                            <Button className="w-full" onClick={onRetry}>
                                Try again
                            </Button>
                        )
                    ) : undefined
                }
                liveSignals={
                    job ? (
                        <LiveSignalsCard
                            metrics={{
                                filesIndexed: { completed: job.metrics.filesIndexed, total: job.metrics.totalFiles },
                                linesInspected: job.metrics.linesInspected,
                            }}
                        />
                    ) : draft.source === "files" ? (
                        <div className="text-sm text-subtle">
                            {draft.files.length} file{draft.files.length === 1 ? "" : "s"} submitted
                        </div>
                    ) : undefined
                }
                analysisContext={
                    <dl className="flex flex-col gap-2 text-sm">
                        <div className="flex items-center justify-between gap-2">
                            <dt className="text-subtle">Project</dt>
                            <dd className="font-medium text-foreground">
                                {draft.context.projectName || "Not specified"}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <dt className="text-subtle">Framework</dt>
                            <dd className="font-medium text-foreground">
                                {draft.context.framework || "Not specified"}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <dt className="text-subtle">Started</dt>
                            <dd className="font-medium text-foreground">{effectiveStartedAt.toLocaleTimeString()}</dd>
                        </div>
                        {remaining ? (
                            <div className="flex items-center justify-between gap-2">
                                <dt className="text-subtle">Estimated remaining</dt>
                                <dd className="font-medium text-brand-soft">About {formatDuration(remaining * 1000)}</dd>
                            </div>
                        ) : null}
                    </dl>
                }
                progress={
                    <div data-testid="analysis-progress" className="flex flex-col gap-4">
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
                                {reasons.length > 0 ? (
                                    <ul className="mt-2 flex flex-col gap-1 text-xs">
                                        {reasons.map((reason) => (
                                            <li key={reason.path} className="break-all">
                                                <span className="font-mono">{reason.path}</span>: {reason.message}
                                            </li>
                                        ))}
                                    </ul>
                                ) : null}
                            </div>
                        ) : (
                            <>
                                {job ? (
                                    <div className="flex items-center gap-3">
                                        <div className="min-w-0 flex-1">
                                            <AnalysisProgressBar progressPercent={job.progressPercent} />
                                        </div>
                                        <span data-testid="analysis-percent" className="text-lg font-semibold tabular-nums text-brand">
                                            {job.progressPercent}%
                                        </span>
                                    </div>
                                ) : (
                                    <div
                                        role="progressbar"
                                        aria-label="Analysis in progress"
                                        className="h-1.5 w-full overflow-hidden rounded-full bg-surface-strong"
                                    >
                                        <div className="h-full w-1/3 animate-pulse rounded-full bg-brand" />
                                    </div>
                                )}
                                <div role="status" className="text-xs text-subtle">
                                    {job?.status === "queued" ? "Waiting to start…" : "Analyzing…"} {elapsedSeconds}s elapsed
                                </div>
                                {cancelProblem ? (
                                    <p
                                        data-testid="cancel-problem"
                                        aria-live="polite"
                                        className="rounded-lg border border-line bg-surface p-3 text-sm text-foreground"
                                    >
                                        {cancelProblem.message}
                                    </p>
                                ) : null}
                            </>
                        )}
                        {stages.length > 0 ? <AnalysisStageList stages={stages} /> : null}
                    </div>
                }
            />
        </AnalysisStageLayout>
    );
}
