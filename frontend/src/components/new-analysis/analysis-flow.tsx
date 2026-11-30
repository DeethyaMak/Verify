import { useEffect, useRef, useState } from "react";
import { AnalysisPage } from "@/components/new-analysis/analysis-page";
import { NewAnalysisPage } from "@/components/new-analysis/new-analysis-page";
import { ResultsPage } from "@/components/new-analysis/results-page";
import { runAnalysis, type AnalysisDraft, type AnalysisResult } from "@/lib/analysis";
import { ApiError } from "@/lib/api";

type Stage = "input" | "analysis" | "results";

/**
 * Owns the Input → Analysis → Results flow: which stage is showing, the
 * submitted draft, and the outcome. Failures keep the draft so the user can
 * retry or go back and edit without losing their input.
 *
 * There is no analysis ID yet (the backend is synchronous), so the Analysis
 * stage simply waits on the request. When the backend gains async analyses,
 * `start` is the one place that changes.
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
    const controllerRef = useRef<AbortController | null>(null);
    /**
     * Guards against duplicate submissions (e.g. a double-click of "Analyze
     * code" before the Input stage unmounts): true for the whole lifetime of
     * a `start()` call, including retries, so a second call while one is
     * already running is a no-op (FE-04G).
     */
    const isRunningRef = useRef(false);

    useEffect(() => () => controllerRef.current?.abort(), []);

    const start = async (nextDraft: AnalysisDraft) => {
        if (isRunningRef.current) {
            return;
        }
        isRunningRef.current = true;

        controllerRef.current?.abort();
        const controller = new AbortController();
        controllerRef.current = controller;

        setDraft(nextDraft);
        setResult(null);
        setError(null);
        setCapReached(false);
        setStartedAt(new Date());
        setCompletedAt(null);
        setStage("analysis");

        try {
            const nextResult = await runAnalysis(nextDraft, controller.signal);
            if (controller.signal.aborted) {
                return;
            }
            setResult(nextResult);
            setCompletedAt(new Date());
            setStage("results");
        } catch (caught) {
            if (controller.signal.aborted) {
                return;
            }
            setError(caught instanceof Error ? caught.message : "Analysis failed.");
            setCapReached(caught instanceof ApiError && caught.status === 403);
        } finally {
            isRunningRef.current = false;
        }
    };

    const backToInput = () => {
        controllerRef.current?.abort();
        setError(null);
        setCapReached(false);
        setStage("input");
    };

    const newAnalysis = () => {
        controllerRef.current?.abort();
        setDraft(undefined);
        setResult(null);
        setError(null);
        setCapReached(false);
        setStage("input");
    };

    if (stage === "analysis" && draft) {
        return (
            <AnalysisPage
                draft={draft}
                error={error}
                capReached={capReached}
                onCancel={backToInput}
                onRetry={() => start(draft)}
                startedAt={startedAt ?? undefined}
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
