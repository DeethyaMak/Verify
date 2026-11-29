import { ErrorNotice } from "@/components/history/page-frame";
import type { ReportExportState } from "@/lib/use-report-export";

/** What happened to the last export: nothing to show, a started download, or a failure that can be retried. */
export function ExportReportStatus({ state, onRetry }: { state: ReportExportState; onRetry: () => void }) {
    if (state.status === "failed") {
        return <ErrorNotice message={state.message} onRetry={onRetry} />;
    }
    if (state.status === "started") {
        return (
            <p role="status" className="text-sm text-subtle">
                Download started: {state.filename}
            </p>
        );
    }
    return null;
}
