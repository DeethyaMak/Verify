import { useState } from "react";
import { Link } from "react-router-dom";

import { SeverityChip } from "@/components/new-analysis/severity-chip";
import type { AnalysisSummary, IssueSeverity } from "@/lib/api";
import { formatTimestamp } from "@/lib/formatting";

const SEVERITIES: IssueSeverity[] = ["error", "warning", "info"];

export interface AnalysisListProps {
    items: AnalysisSummary[];
    /** Called after the user confirms deleting an analysis. Reject to keep the row. */
    onDelete: (id: string) => Promise<void>;
    /** Hide the project name when the list is already about one project. */
    showProject?: boolean;
}

/** Saved analyses, newest first. Each row opens the saved result. */
export function AnalysisList({ items, onDelete, showProject = true }: AnalysisListProps) {
    const [confirming, setConfirming] = useState<string | null>(null);
    const [failure, setFailure] = useState<string | null>(null);

    const remove = async (id: string) => {
        setFailure(null);
        try {
            await onDelete(id);
            setConfirming(null);
        } catch (caught) {
            setFailure(caught instanceof Error ? caught.message : "Could not delete the analysis.");
        }
    };

    return (
        <div className="flex flex-col gap-2">
            {failure && (
                <p role="alert" className="text-sm text-destructive">
                    {failure}
                </p>
            )}
            <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised">
                {items.map((item) => (
                    <li key={item.id} data-testid="analysis-row" className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                        <Link
                            to={`/history/${item.id}`}
                            className="flex min-w-0 flex-1 flex-col gap-1 outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                            <span className="text-sm font-medium text-foreground">{formatTimestamp(item.created_at)}</span>
                            <span className="truncate text-xs text-subtle">
                                {showProject && <>{item.project_name ?? "No project"} · </>}
                                {item.file_count} {item.file_count === 1 ? "file" : "files"}
                                {item.framework ? ` · ${item.framework}` : ""}
                            </span>
                        </Link>

                        <span className="flex flex-wrap items-center gap-2">
                            {item.total_issues === 0 ? (
                                <span className="text-xs text-subtle">No issues</span>
                            ) : (
                                SEVERITIES.filter((severity) => item.issues_by_severity[severity]).map((severity) => (
                                    <SeverityChip key={severity} severity={severity}>
                                        {item.issues_by_severity[severity]} {severity}
                                    </SeverityChip>
                                ))
                            )}
                        </span>

                        {confirming === item.id ? (
                            <span className="flex items-center gap-2 text-sm">
                                <button type="button" onClick={() => void remove(item.id)} className="text-destructive underline underline-offset-4">
                                    Confirm delete
                                </button>
                                <button type="button" onClick={() => setConfirming(null)} className="text-subtle underline underline-offset-4">
                                    Cancel
                                </button>
                            </span>
                        ) : (
                            <button
                                type="button"
                                aria-label={`Delete analysis from ${formatTimestamp(item.created_at)}`}
                                onClick={() => setConfirming(item.id)}
                                className="text-sm text-subtle underline-offset-4 hover:text-destructive hover:underline"
                            >
                                Delete
                            </button>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
}
