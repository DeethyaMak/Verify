import { useEffect, useRef, useState } from "react";
import { AnalysisPage } from "@/components/new-analysis/analysis-page";
import { NewAnalysisPage } from "@/components/new-analysis/new-analysis-page";
import { ResultsPage } from "@/components/new-analysis/results-page";
import { runAnalysis, type AnalysisDraft } from "@/lib/analysis";
import type { ReviewResult } from "@/lib/api";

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
    const [result, setResult] = useState<ReviewResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const controllerRef = useRef<AbortController | null>(null);

    useEffect(() => () => controllerRef.current?.abort(), []);

    const start = async (nextDraft: AnalysisDraft) => {
        controllerRef.current?.abort();
        const controller = new AbortController();
        controllerRef.current = controller;

        setDraft(nextDraft);
        setResult(null);
        setError(null);
        setStage("analysis");

        try {
            const nextResult = await runAnalysis(nextDraft, controller.signal);
            if (controller.signal.aborted) {
                return;
            }
            setResult(nextResult);
            setStage("results");
        } catch (caught) {
            if (controller.signal.aborted) {
                return;
            }
            setError(caught instanceof Error ? caught.message : "Analysis failed.");
        }
    };

    const backToInput = () => {
        controllerRef.current?.abort();
        setError(null);
        setStage("input");
    };

    const newAnalysis = () => {
        controllerRef.current?.abort();
        setDraft(undefined);
        setResult(null);
        setError(null);
        setStage("input");
    };

    if (stage === "analysis" && draft) {
        return <AnalysisPage draft={draft} error={error} onCancel={backToInput} onRetry={() => start(draft)} />;
    }

    if (stage === "results" && draft && result) {
        return <ResultsPage draft={draft} result={result} onEditInput={backToInput} onNewAnalysis={newAnalysis} />;
    }

    return <NewAnalysisPage onSubmit={start} initialDraft={draft} />;
}
