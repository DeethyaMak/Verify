import { AnalysisReadyCard, type AnalysisReadyCardProps } from "@/components/new-analysis/analysis-ready-card";
import { ProjectContextCard } from "@/components/new-analysis/project-context-card";

/**
 * Right-column sidebar of the New Analysis page (FE-04A).
 * Composes the ProjectContextCard and AnalysisReadyCard. Content is
 * independent of the selected input method in AnalysisInputWorkspace
 * (see FE-04A Scope Clarifications); the page only supplies readiness and
 * the analyze action.
 */
export function AnalysisSidebar(props: AnalysisReadyCardProps) {
    return (
        <aside data-testid="analysis-sidebar" className="flex flex-col gap-4">
            <ProjectContextCard />
            <AnalysisReadyCard {...props} />
        </aside>
    );
}
