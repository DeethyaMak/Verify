import { Download, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "@/components/auth/auth-context";
import { AnalysisCompleteBadge } from "@/components/new-analysis/analysis-complete-badge";
import { ReferenceNotice } from "@/components/documents/reference-notice";
import { FixAll } from "@/components/fixes/fix-all";
import type { FixContext } from "@/components/fixes/fix-action";
import { AnalysisResults } from "@/components/new-analysis/analysis-results";
import { AnalysisStageLayout } from "@/components/new-analysis/analysis-stage-layout";
import { SaveToProject } from "@/components/new-analysis/save-to-project";
import { ProjectFindingsPanel } from "@/components/new-analysis/project-findings";
import { RelationsPanel } from "@/components/new-analysis/relations-panel";
import { SeveritySummary } from "@/components/new-analysis/severity-summary";
import { ExportReportStatus } from "@/components/reports/export-report-status";
import { CategoriesPanel } from "@/components/new-analysis/categories-panel";
import { VerificationStatusPanel } from "@/components/new-analysis/verification-status-panel";
import { Button } from "@/components/ui/button";
import {
    analyzedFileCount,
    describeDraft,
    formatCompletedAt,
    formatDuration,
    totalFindingsCount,
    type AnalysisDraft,
    type AnalysisResult,
} from "@/lib/analysis";
import { issuesToFix } from "@/lib/fix-issues";
import { getDefaultFileName } from "@/lib/languages";
import { useReportExport } from "@/lib/use-report-export";

export interface ResultsPageProps {
    draft: AnalysisDraft;
    result: AnalysisResult;
    /** Return to the Input stage with the submitted input still filled in. */
    onEditInput: () => void;
    /** Return to an empty Input stage. */
    onNewAnalysis: () => void;
    /** Client-recorded time the analysis began, when known (owned by AnalysisFlow). Used for the real duration shown in the header. */
    startedAt?: Date;
    /** Client-recorded time the analysis finished, when known (owned by AnalysisFlow). Omitted (not fabricated) until a real result has arrived. */
    completedAt?: Date;
    /**
     * Replaces the Export report action. Without it, the button downloads the
     * saved analysis (`result.analysis_id`) as a Markdown report, and is
     * disabled when the analysis wasn't saved.
     */
    onExport?: () => void;
}

function plural(count: number, word: string) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** Results stage of the Input → Analysis → Results flow. */
export function ResultsPage({
    draft,
    result,
    onEditInput,
    onNewAnalysis,
    startedAt,
    completedAt,
    onExport,
}: ResultsPageProps) {
    const { status, configured } = useAuth();
    const reportExport = useReportExport(result.analysis_id);
    const exporting = reportExport.state.status === "exporting";
    const exportUnavailable =
        onExport || result.analysis_id
            ? null
            : configured && status === "signed-out"
              ? "To export a report, sign in before you run an analysis."
              : "This analysis wasn't saved to your history, so it can't be exported.";
    const [savedProjectId, setSavedProjectId] = useState<string | null>(null);

    // Fixes edit a project's saved files, so they become available once these files are saved to a project.
    const fixContext = useMemo<FixContext | undefined>(() => {
        if (!savedProjectId) return undefined;
        // A pasted snippet is saved as a file with a default name, not under the label its results carry.
        const pathOf = draft.source === "snippet" ? () => getDefaultFileName(draft.language) : undefined;
        return { projectId: savedProjectId, pathOf };
    }, [savedProjectId, draft]);

    const projectName = draft.context.projectName.trim();
    const title = projectName || "Analysis Results";

    const metadataParts = [
        `${plural(totalFindingsCount(result), "finding")} across ${plural(analyzedFileCount(result), "file")}`,
        describeDraft(draft),
    ];
    if (completedAt) {
        metadataParts.push(`completed ${formatCompletedAt(completedAt)}`);
        if (startedAt) {
            metadataParts.push(formatDuration(completedAt.getTime() - startedAt.getTime()));
        }
    }
    const subtitle = `${metadataParts.join(" · ")}.`;

    return (
        <AnalysisStageLayout
            currentStep="results"
            title={title}
            subtitle={subtitle}
            badge={<AnalysisCompleteBadge />}
            actions={
                <>
                    <Button
                        variant="outline"
                        onClick={onExport ?? (() => void reportExport.run())}
                        disabled={exporting || exportUnavailable !== null}
                        aria-describedby={exportUnavailable ? "export-unavailable" : undefined}
                    >
                        <Download aria-hidden="true" />
                        {exporting ? "Exporting…" : "Export report"}
                    </Button>
                    <Button onClick={onNewAnalysis}>
                        <Plus aria-hidden="true" />
                        New analysis
                    </Button>
                </>
            }
        >
            {exportUnavailable && (
                <p id="export-unavailable" className="text-sm text-subtle">
                    {exportUnavailable}
                </p>
            )}
            <ExportReportStatus state={reportExport.state} onRetry={() => void reportExport.run()} />
            <SeveritySummary result={result} />
            {status === "signed-in" ? (
                <section
                    aria-labelledby="fix-these-heading"
                    data-testid="fix-these-issues"
                    className="flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4"
                >
                    <h2 id="fix-these-heading" className="text-base font-medium text-foreground">
                        Fix these issues
                    </h2>
                    <p className="text-sm text-subtle">
                        {savedProjectId
                            ? "Saved. Each issue below now has a Suggest fix button, and you can apply every automatic fix at once."
                            : "Save these files to a project and each issue gets a Suggest fix button. Every fix is shown as a diff first and saved as a version you can restore."}
                    </p>
                    <div>
                        <SaveToProject draft={draft} onSaved={setSavedProjectId} />
                    </div>
                </section>
            ) : configured && status === "signed-out" ? (
                <p data-testid="fix-sign-in-hint" className="text-sm text-subtle">
                    <Link to="/login" className="text-brand underline underline-offset-4">
                        Sign in
                    </Link>{" "}
                    to fix these issues in your code and keep every version.
                </p>
            ) : null}
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
                <div className="flex flex-col gap-6 lg:col-span-2">
                    <ReferenceNotice reference={result.reference} />
                    {fixContext && <FixAll context={fixContext} issues={issuesToFix(result, fixContext.pathOf)} />}
                    <ProjectFindingsPanel project={result.project} />
                    <RelationsPanel graph={result.graph} />
                    <AnalysisResults result={result} fixContext={fixContext} />
                </div>
                <div className="flex flex-col gap-6">
                    <VerificationStatusPanel counts={result.verificationCounts} />
                    <CategoriesPanel counts={result.issuesByCategory} />
                </div>
            </div>
            <div className="flex flex-wrap items-end gap-3">
                <Button variant="outline" onClick={onEditInput}>
                    Edit input
                </Button>
            </div>
        </AnalysisStageLayout>
    );
}
