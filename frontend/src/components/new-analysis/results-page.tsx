import { AnalysisResults } from "@/components/new-analysis/analysis-results";
import { AnalysisStageLayout } from "@/components/new-analysis/analysis-stage-layout";
import { SaveToProject } from "@/components/new-analysis/save-to-project";
import { ProjectFindingsPanel } from "@/components/new-analysis/project-findings";
import { RelationsPanel } from "@/components/new-analysis/relations-panel";
import { Button } from "@/components/ui/button";
import { describeDraft, type AnalysisDraft, type AnalysisResult } from "@/lib/analysis";

export interface ResultsPageProps {
    draft: AnalysisDraft;
    result: AnalysisResult;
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
            <ProjectFindingsPanel project={result.project} />
            <RelationsPanel graph={result.graph} />
            <AnalysisResults result={result} />
            <div className="flex flex-wrap items-end gap-3">
                <Button onClick={onNewAnalysis}>New analysis</Button>
                <Button variant="outline" onClick={onEditInput}>
                    Edit input
                </Button>
                <SaveToProject draft={draft} />
            </div>
        </AnalysisStageLayout>
    );
}
