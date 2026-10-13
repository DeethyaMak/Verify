import { AnalysisResults } from "@/components/new-analysis/analysis-results";
import { AnalysisStageLayout } from "@/components/new-analysis/analysis-stage-layout";
import { Button } from "@/components/ui/button";
import { describeDraft, type AnalysisDraft } from "@/lib/analysis";
import type { ReviewResult } from "@/lib/api";

export interface ResultsPageProps {
    draft: AnalysisDraft;
    result: ReviewResult;
    /** Return to the Input stage with the submitted input still filled in. */
    onEditInput: () => void;
    /** Return to an empty Input stage. */
    onNewAnalysis: () => void;
}

/** Results stage of the Input → Analysis → Results flow. */
export function ResultsPage({ draft, result, onEditInput, onNewAnalysis }: ResultsPageProps) {
    return (
        <AnalysisStageLayout
            currentStep="results"
            title="Analysis results"
            subtitle={`Findings for ${describeDraft(draft)}.`}
        >
            <AnalysisResults result={result} />
            <div className="flex gap-3">
                <Button onClick={onNewAnalysis}>New analysis</Button>
                <Button variant="outline" onClick={onEditInput}>
                    Edit input
                </Button>
            </div>
        </AnalysisStageLayout>
    );
}
