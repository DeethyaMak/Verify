import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { ReferenceNotice } from "@/components/documents/reference-notice";
import { FixAll } from "@/components/fixes/fix-all";
import { ResultSections } from "@/components/history/result-sections";
import { ErrorNotice, LoadingNotice, PageFrame } from "@/components/history/page-frame";
import { ExportReportStatus } from "@/components/reports/export-report-status";
import { Button } from "@/components/ui/button";
import { deleteAnalysis, getAnalysis } from "@/lib/api";
import { formatTimestamp } from "@/lib/formatting";
import { useLoad } from "@/lib/use-load";
import { useReportExport } from "@/lib/use-report-export";

/** One saved analysis, shown the way the Results stage shows a fresh one. */
export function SavedAnalysisPage() {
    const { analysisId = "" } = useParams();
    const navigate = useNavigate();
    const analysis = useLoad((signal) => getAnalysis(analysisId, signal), [analysisId]);
    const [confirming, setConfirming] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const remove = async () => {
        setDeleteError(null);
        try {
            await deleteAnalysis(analysisId);
            navigate("/history", { replace: true });
        } catch (caught) {
            setDeleteError(caught instanceof Error ? caught.message : "Could not delete the analysis.");
        }
    };

    const data = analysis.data;
    const reportExport = useReportExport(data?.id);
    const exporting = reportExport.state.status === "exporting";
    // Fixes edit a project's saved files, so they need the analysis to belong to a project.
    const fixContext = data?.project_id ? { projectId: data.project_id, analysisId: data.id } : undefined;
    const subtitle = data
        ? [formatTimestamp(data.created_at), data.project_name ?? "No project", data.framework].filter(Boolean).join(" · ")
        : undefined;

    return (
        <PageFrame
            data-testid="saved-analysis-page"
            title="Saved analysis"
            subtitle={subtitle}
            actions={
                <>
                    <Button variant="outline" asChild>
                        <Link to="/history">Back to history</Link>
                    </Button>
                    {data && (
                        <Button variant="outline" onClick={() => void reportExport.run()} disabled={exporting}>
                            {exporting ? "Exporting…" : "Export report"}
                        </Button>
                    )}
                    {data &&
                        (confirming ? (
                            <>
                                <Button variant="destructive" onClick={() => void remove()}>
                                    Confirm delete
                                </Button>
                                <Button variant="ghost" onClick={() => setConfirming(false)}>
                                    Cancel
                                </Button>
                            </>
                        ) : (
                            <Button variant="outline" onClick={() => setConfirming(true)}>
                                Delete
                            </Button>
                        ))}
                </>
            }
        >
            {deleteError && <ErrorNotice message={deleteError} />}
            <ExportReportStatus state={reportExport.state} onRetry={() => void reportExport.run()} />
            {analysis.error ? (
                <ErrorNotice message={analysis.error} onRetry={analysis.reload} />
            ) : analysis.loading || !data ? (
                <LoadingNotice />
            ) : (
                <>
                    <ReferenceNotice reference={data.result.reference} />
                    {fixContext && <FixAll context={fixContext} />}
                    <ResultSections result={data.result} fixContext={fixContext} />
                </>
            )}
        </PageFrame>
    );
}
