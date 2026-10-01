import { AnalysisReadyCard } from "@/components/new-analysis/analysis-ready-card";
import { ProjectContextCard } from "@/components/new-analysis/project-context-card";

/**
 * Right-column sidebar of the New Analysis page (FE-04A).
 * Composes the ProjectContextCard and AnalysisReadyCard placeholders.
 * Content is independent of the selected input method in
 * AnalysisInputWorkspace (see FE-04A Scope Clarifications).
 */
export function AnalysisSidebar() {
    return (
        <aside data-testid="analysis-sidebar" className="flex flex-col gap-4">
            <ProjectContextCard />
            <AnalysisReadyCard />
        </aside>
    );
}
