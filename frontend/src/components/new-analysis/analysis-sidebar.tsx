import { AnalysisReadyCard, type AnalysisReadyCardProps } from "@/components/new-analysis/analysis-ready-card";
import { ProjectContextCard } from "@/components/new-analysis/project-context-card";
import { EMPTY_PROJECT_CONTEXT, type ProjectContext } from "@/lib/project-context";

export interface AnalysisSidebarProps extends AnalysisReadyCardProps {
    projectContext?: ProjectContext;
    onProjectContextChange?: (value: ProjectContext) => void;
}

/**
 * Right-column sidebar of the New Analysis page (FE-04A).
 * Composes the ProjectContextCard and AnalysisReadyCard. Content is
 * independent of the selected input method in AnalysisInputWorkspace
 * (see FE-04A Scope Clarifications); the page supplies readiness, the
 * analyze action, and the project context state (FE-04E).
 */
export function AnalysisSidebar({
    projectContext = EMPTY_PROJECT_CONTEXT,
    onProjectContextChange,
    ...readyCardProps
}: AnalysisSidebarProps) {
    return (
        <aside data-testid="analysis-sidebar" className="flex flex-col gap-4">
            <ProjectContextCard value={projectContext} onChange={onProjectContextChange ?? (() => { })} />
            <AnalysisReadyCard {...readyCardProps} />
        </aside>
    );
}
