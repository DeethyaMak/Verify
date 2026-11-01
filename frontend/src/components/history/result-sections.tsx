import { AnalysisResults } from "@/components/new-analysis/analysis-results";
import { ProjectFindingsPanel } from "@/components/new-analysis/project-findings";
import { RelationsPanel } from "@/components/new-analysis/relations-panel";
import type { ProjectReviewResult } from "@/lib/api";

/** The findings, graph and per-file reviews of an analysis, as the Results stage shows them. */
export function ResultSections({ result }: { result: ProjectReviewResult }) {
    return (
        <>
            <ProjectFindingsPanel project={result.project} />
            <RelationsPanel graph={result.graph} />
            <AnalysisResults result={result} />
        </>
    );
}
