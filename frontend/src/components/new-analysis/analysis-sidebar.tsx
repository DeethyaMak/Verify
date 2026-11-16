import { AnalysisReadyCard, type AnalysisReadyCardProps } from "@/components/new-analysis/analysis-ready-card";
import { ReferenceCard } from "@/components/documents/reference-card";
import { ProjectContextCard } from "@/components/new-analysis/project-context-card";
import { EMPTY_PROJECT_CONTEXT, type ProjectContext } from "@/lib/project-context";

export interface AnalysisSidebarProps extends AnalysisReadyCardProps {
    projectContext?: ProjectContext;
    onProjectContextChange?: (value: ProjectContext) => void;
    /** Ids of the user's documents this analysis is judged against; none means a normal analysis. */
    documentIds?: string[];
    onDocumentIdsChange?: (ids: string[]) => void;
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
    documentIds = [],
    onDocumentIdsChange,
    ...readyCardProps
}: AnalysisSidebarProps) {
    return (
        <aside data-testid="analysis-sidebar" className="flex flex-col gap-4">
            <ProjectContextCard value={projectContext} onChange={onProjectContextChange ?? (() => { })} />
            <ReferenceCard selected={documentIds} onChange={onDocumentIdsChange ?? (() => { })} />
            <AnalysisReadyCard {...readyCardProps} />
        </aside>
    );
}
