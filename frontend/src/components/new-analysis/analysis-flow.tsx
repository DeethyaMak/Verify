import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-context";
import { AnalysisPage, type AnalysisPageProps } from "@/components/new-analysis/analysis-page";
import { NewAnalysisPage } from "@/components/new-analysis/new-analysis-page";
import { ResultsPage } from "@/components/new-analysis/results-page";
import { runAnalysis, type AnalysisDraft, type AnalysisResult } from "@/lib/analysis";
import { AnalysisCancelledError, AnalysisFailedError } from "@/lib/analysis-job";
import { ApiError, cancelAnalysisJob, type AnalysisJob } from "@/lib/api";

type Stage = "input" | "analysis" | "results";

const TOO_LATE_TO_CANCEL = "It's too late to cancel: the analysis is finishing.";
const CANCEL_FAILED = "Couldn't cancel the analysis. It's still running; check your connection and try again.";

/** One run of the analysis. A retry is a new attempt, so a late answer to an old one is easy to ignore. */
interface Attempt {
    controller: AbortController;
    /** Known once the backend has accepted the job. */
    jobId: string | null;
    signedIn: boolean;
    /** The user asked to cancel and the backend hasn't answered yet. */
    cancelRequested: boolean;
    /** Whether to cancel the backend job when this attempt stops being watched. */
    cancelWhenAbandoned: boolean;
}

/**
 * Owns the Input → Analysis → Results flow: which stage is showing, the
 * submitted draft, and the outcome. Failures keep the draft so the user can
 * retry or go back and edit without losing their input.
 *
 * The analysis runs as a backend job: the Analysis stage follows its progress, and cancelling stops the job.
 * Leaving the page during a signed-in user's analysis lets it finish, so it reaches their history. A guest's
 * is cancelled, since nothing could ever show its results.
 */
export function AnalysisFlow() {
    const [stage, setStage] = useState<Stage>("input");
    const [draft, setDraft] = useState<AnalysisDraft | undefined>();
    const [result, setResult] = useState<AnalysisResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    /** When the current analysis attempt began; reset on every `start()` call (including retries), since AnalysisPage stays mounted across a retry. */
    const [startedAt, setStartedAt] = useState<Date | null>(null);
    /** When the current analysis attempt actually finished (FE-05D Results header); null while none has finished yet. */
    const [completedAt, setCompletedAt] = useState<Date | null>(null);
    /** Set when `error` is the guest analysis cap (a 403 from the backend, FE-NAV-03). */
    const [capReached, setCapReached] = useState(false);
    const [job, setJob] = useState<AnalysisJob | null>(null);
    const [fileErrors, setFileErrors] = useState<AnalysisPageProps["fileErrors"]>();
    const [cancelling, setCancelling] = useState(false);
    const [cancelProblem, setCancelProblem] = useState<AnalysisPageProps["cancelProblem"]>(null);
    const signedIn = useAuth().status === "signed-in";
    const attemptRef = useRef<Attempt | null>(null);
    /**
     * Guards against duplicate submissions (e.g. a double-click of "Analyze
     * code" before the Input stage unmounts): true for the whole lifetime of
     * a `start()` call, including retries, so a second call while one is
     * already running is a no-op (FE-04G).
     */
    const isRunningRef = useRef(false);

    useEffect(() => () => attemptRef.current?.controller.abort(), []);

    const resetAttemptState = () => {
        setError(null);
        setCapReached(false);
        setJob(null);
        setFileErrors(undefined);
        setCancelling(false);
        setCancelProblem(null);
    };

    /** Stops watching the current attempt, which also lets a new one start. */
    const stopWatching = () => {
        attemptRef.current?.controller.abort();
        isRunningRef.current = false;
    };

    const backToInput = () => {
        stopWatching();
        resetAttemptState();
        setStage("input");
    };

    const start = async (nextDraft: AnalysisDraft) => {
        if (isRunningRef.current) {
            return;
        }
        isRunningRef.current = true;

        attemptRef.current?.controller.abort();
        const attempt: Attempt = {
            controller: new AbortController(),
            jobId: null,
            signedIn,
            cancelRequested: false,
            cancelWhenAbandoned: !signedIn,
        };
        attemptRef.current = attempt;
        const { signal } = attempt.controller;

        setDraft(nextDraft);
        setResult(null);
        resetAttemptState();
        setStartedAt(new Date());
        setCompletedAt(null);
        setStage("analysis");

        try {
            const nextResult = await runAnalysis(nextDraft, {
                signal,
                onStatus: (status) => {
                    if (signal.aborted) return;
                    attempt.jobId = status.analysisId;
                    setJob(status);
                },
                cancelOnAbort: () => attempt.cancelWhenAbandoned,
            });
            if (signal.aborted) {
                return;
            }
            setResult(nextResult);
            setCompletedAt(new Date());
            setStage("results");
        } catch (caught) {
            if (signal.aborted) {
                return;
            }
            if (caught instanceof AnalysisCancelledError && attempt.cancelRequested) {
                // A status check saw the cancellation before the cancel request itself answered.
                attempt.cancelWhenAbandoned = false;
                backToInput();
                return;
            }
            setCancelling(false);
            setCancelProblem(null);
            setError(caught instanceof Error ? caught.message : "Analysis failed.");
            setFileErrors(caught instanceof AnalysisFailedError ? caught.files : undefined);
            setCapReached(caught instanceof ApiError && caught.status === 403);
        } finally {
            if (attemptRef.current === attempt) {
                isRunningRef.current = false;
            }
        }
    };

    /** The Analysis stage's Cancel button, which reads "Edit input" once the analysis has failed. */
    const cancel = async () => {
        const attempt = attemptRef.current;
        if (error || !attempt) {
            backToInput();
            return;
        }
        if (!attempt.jobId) {
            attempt.cancelWhenAbandoned = true; // cancelled as soon as the backend says what its id is
            backToInput();
            return;
        }

        const stillWatching = () => attemptRef.current === attempt && !attempt.controller.signal.aborted;
        attempt.cancelRequested = true;
        setCancelling(true);
        setCancelProblem(null);
        try {
            await cancelAnalysisJob(attempt.jobId);
        } catch (caught) {
            if (!stillWatching()) return;
            const status = caught instanceof ApiError ? caught.status : undefined;
            if (status === 404) {
                attempt.cancelWhenAbandoned = false; // the backend no longer has it
                backToInput();
                return;
            }
            // Keep following it: it may be about to deliver results.
            attempt.cancelRequested = false;
            setCancelling(false);
            setCancelProblem(
                status === 409 ? { message: TOO_LATE_TO_CANCEL, tooLate: true } : { message: CANCEL_FAILED, tooLate: false }
            );
            return;
        }
        if (!stillWatching()) return;
        attempt.cancelWhenAbandoned = false; // already cancelled
        backToInput();
    };

    const newAnalysis = () => {
        stopWatching();
        resetAttemptState();
        setDraft(undefined);
        setResult(null);
        setStage("input");
    };

    if (stage === "analysis" && draft) {
        return (
            <AnalysisPage
                draft={draft}
                error={error}
                capReached={capReached}
                onCancel={cancel}
                onRetry={() => start(draft)}
                startedAt={startedAt ?? undefined}
                job={job}
                signedIn={attemptRef.current?.signedIn ?? signedIn}
                cancelling={cancelling}
                cancelProblem={cancelProblem}
                fileErrors={fileErrors}
            />
        );
    }

    if (stage === "results" && draft && result) {
        return (
            <ResultsPage
                draft={draft}
                result={result}
                onEditInput={backToInput}
                onNewAnalysis={newAnalysis}
                startedAt={startedAt ?? undefined}
                completedAt={completedAt ?? undefined}
            />
        );
    }

    return <NewAnalysisPage onSubmit={start} initialDraft={draft} />;
}
