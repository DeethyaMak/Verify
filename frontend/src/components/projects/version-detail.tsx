import { useState } from "react";
import { Link } from "react-router-dom";

import { formatFileSize } from "@/components/code-file-upload/file-validation";
import { ErrorNotice, LoadingNotice } from "@/components/history/page-frame";
import { DiffView } from "@/components/projects/diff-view";
import { Button } from "@/components/ui/button";
import { checkoutVersion, getVersion, getVersionDiff, type VersionFileStatus, type VersionNode } from "@/lib/api";
import { formatTimestamp } from "@/lib/formatting";
import { useLoad } from "@/lib/use-load";

const STATUS_LABELS: Record<VersionFileStatus, string> = {
    added: "Added",
    modified: "Modified",
    deleted: "Deleted",
    unchanged: "Unchanged",
};

function FileDiff({ projectId, versionId, path }: { projectId: string; versionId: string; path: string }) {
    const diff = useLoad((signal) => getVersionDiff(projectId, versionId, path, signal), [projectId, versionId, path]);

    if (diff.error) return <ErrorNotice message={diff.error} onRetry={diff.reload} />;
    if (!diff.data) return <LoadingNotice label="Loading changes…" />;
    if (diff.data.diff === "") return <p className="text-sm text-subtle">No changes to this file.</p>;

    return <DiffView diff={diff.data.diff} label={`Changes to ${path}`} data-testid="version-diff" />;
}

export interface VersionDetailProps {
    projectId: string;
    version: VersionNode;
    /** Called after the project's files were replaced by this version's. */
    onRestored: () => void;
}

/** What one version changed, file by file, with the diffs and a way back to it. */
export function VersionDetail({ projectId, version, onRestored }: VersionDetailProps) {
    const detail = useLoad((signal) => getVersion(projectId, version.id, signal), [projectId, version.id]);
    const [openPath, setOpenPath] = useState<string | null>(null);
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const restore = async () => {
        setBusy(true);
        setError(null);
        try {
            await checkoutVersion(projectId, version.id);
            setConfirming(false);
            onRestored();
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not restore this version.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <section aria-label="Selected version" className="flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4">
            <header className="flex flex-col gap-1">
                <h3 className="text-base font-medium text-foreground">{version.message}</h3>
                <p className="text-xs text-subtle">
                    {formatTimestamp(version.created_at)} · {version.file_count} {version.file_count === 1 ? "file" : "files"}
                </p>
                {version.analysis && (
                    <Link to={`/history/${version.analysis.id}`} className="text-sm underline underline-offset-4">
                        Last analysis: {version.analysis.total_issues} {version.analysis.total_issues === 1 ? "issue" : "issues"}
                    </Link>
                )}
            </header>

            {version.is_head ? (
                <p className="text-sm text-subtle">This is the project&apos;s current version.</p>
            ) : confirming ? (
                <div className="flex flex-col gap-2">
                    <p className="text-sm text-subtle">
                        This replaces the project&apos;s files with the ones from this version. Nothing is lost: every
                        version stays here, and you can come back to the current one.
                    </p>
                    <div className="flex gap-3">
                        <Button disabled={busy} onClick={() => void restore()}>
                            {busy ? "Restoring…" : "Restore"}
                        </Button>
                        <Button variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>
                            Cancel
                        </Button>
                    </div>
                </div>
            ) : (
                <div>
                    <Button variant="outline" onClick={() => setConfirming(true)}>
                        Restore this version
                    </Button>
                </div>
            )}
            {error && <ErrorNotice message={error} />}

            {detail.error ? (
                <ErrorNotice message={detail.error} onRetry={detail.reload} />
            ) : !detail.data ? (
                <LoadingNotice />
            ) : (
                <ul aria-label="Files in this version" className="flex flex-col divide-y divide-line rounded-md border border-line">
                    {detail.data.files.map((file) => {
                        const changed = file.status !== "unchanged";
                        const open = openPath === file.path;
                        return (
                            <li key={file.path} data-testid="version-file" className="flex flex-col gap-2 px-3 py-2">
                                {/* The details drop under the file name when there is no room, so the name is never squeezed away. */}
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <span className="min-w-[8rem] flex-1 truncate font-mono text-sm text-foreground">{file.path}</span>
                                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                        <span className="text-xs text-subtle">{STATUS_LABELS[file.status]}</span>
                                        {changed && (
                                            <span className="text-xs">
                                                <span className="text-success">+{file.added}</span>{" "}
                                                <span className="text-destructive">−{file.removed}</span>
                                            </span>
                                        )}
                                        {file.size !== null && <span className="text-xs text-subtle">{formatFileSize(file.size)}</span>}
                                        {changed && (
                                            <button
                                                type="button"
                                                aria-expanded={open}
                                                aria-label={`${open ? "Hide" : "Show"} changes to ${file.path}`}
                                                onClick={() => setOpenPath(open ? null : file.path)}
                                                className="text-sm text-subtle underline-offset-4 hover:text-foreground hover:underline"
                                            >
                                                {open ? "Hide changes" : "View changes"}
                                            </button>
                                        )}
                                    </span>
                                </div>
                                {open && <FileDiff projectId={projectId} versionId={version.id} path={file.path} />}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
