import { AnalysisInputWorkspace } from "@/components/new-analysis/analysis-input-workspace";
import { AnalysisPageHeader } from "@/components/new-analysis/analysis-page-header";
import { AnalysisSidebar } from "@/components/new-analysis/analysis-sidebar";
import { NewAnalysisLayout } from "@/components/new-analysis/new-analysis-layout";

/**
 * Top-level New Analysis dashboard page (FE-04A).
 *
 * Renders standalone with no dependency on AppShell or a router (see
 * FE-04A Scope Clarifications), so it can later be embedded inside a
 * shared application shell and mounted at a route without internal
 * restructuring.
 */
export function NewAnalysisPage() {
    return (
        <div data-testid="new-analysis-page" className="flex flex-col gap-6 px-6 py-8">
            <AnalysisPageHeader />
            <NewAnalysisLayout workspace={<AnalysisInputWorkspace />} sidebar={<AnalysisSidebar />} />
        </div>
    );
}
