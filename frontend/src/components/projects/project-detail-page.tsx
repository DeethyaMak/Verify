import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { DocumentPicker } from "@/components/documents/document-picker";
import { AnalysisList } from "@/components/history/analysis-list";
import { ErrorNotice, LoadingNotice, PageFrame } from "@/components/history/page-frame";
import { ResultSections } from "@/components/history/result-sections";
import { ProjectForm } from "@/components/projects/project-form";
import { VersionsSection } from "@/components/projects/versions-section";
import { ACCEPTED_FILE_EXTENSIONS, formatFileSize } from "@/components/code-file-upload/file-validation";
import { Button } from "@/components/ui/button";
import {
    analyzeProject,
    deleteAnalysis,
    deleteProject,
    deleteProjectFile,
    getProject,
    listAnalyses,
    saveProjectFiles,
    updateProject,
    type ProjectReviewResult,
} from "@/lib/api";
import { useLoad } from "@/lib/use-load";

/** One project: its saved files, an Analyze button, and the analyses already run on it. */
export function ProjectDetailPage() {
    const { projectId = "" } = useParams();
    const navigate = useNavigate();
    const fileInput = useRef<HTMLInputElement>(null);

    const project = useLoad((signal) => getProject(projectId, signal), [projectId]);
    const history = useLoad((signal) => listAnalyses({ projectId, limit: 50 }, signal), [projectId]);

    const [editing, setEditing] = useState(false);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [busy, setBusy] = useState<"upload" | "analyze" | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [unsaved, setUnsaved] = useState<ProjectReviewResult | null>(null);
    // The user's documents this analysis is judged against; none means a normal analysis.
    const [documentIds, setDocumentIds] = useState<string[]>([]);
    // Bumped when the project's files change, so the Versions section fetches its tree again.
    const [filesChanged, setFilesChanged] = useState(0);
    const reloadAfterFileChange = () => {
        project.reload();
        setFilesChanged((count) => count + 1);
    };

    const run = async (kind: "upload" | "analyze", action: () => Promise<void>) => {
        setBusy(kind);
        setError(null);
        setNotice(null);
        try {
            await action();
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Something went wrong.");
        } finally {
            setBusy(null);
        }
    };

    const addFiles = (files: File[]) =>
        run("upload", async () => {
            const saved = await saveProjectFiles(projectId, files);
            if (saved.rejected.length > 0) {
                setNotice(`Skipped: ${saved.rejected.map((file) => `${file.path} (${file.error})`).join("; ")}`);
            }
            reloadAfterFileChange();
        });

    const analyze = () =>
        run("analyze", async () => {
            const result = await analyzeProject(projectId, undefined, documentIds);
            if (result.analysis_id) {
                navigate(`/history/${result.analysis_id}`);
                return;
            }
            // Reviewed, but the backend could not save it: still show what it found.
            setUnsaved(result);
            setNotice("The analysis finished but could not be saved to your history.");
            history.reload();
        });

    const removeFile = (path: string) =>
        run("upload", async () => {
            await deleteProjectFile(projectId, path);
            reloadAfterFileChange();
        });

    const removeProject = async () => {
        try {
            await deleteProject(projectId);
            navigate("/projects", { replace: true });
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not delete the project.");
        }
    };

    const data = project.data;
    const subtitle = data ? [data.framework, data.primary_goal].filter(Boolean).join(" · ") || undefined : undefined;

    return (
        <PageFrame
            data-testid="project-detail-page"
            title={data?.name ?? "Project"}
            subtitle={subtitle}
            actions={
                <>
                    <Button variant="outline" asChild>
                        <Link to="/projects">All projects</Link>
                    </Button>
                    {data && !editing && (
                        <Button variant="outline" onClick={() => setEditing(true)}>
                            Edit
                        </Button>
                    )}
                    {data &&
                        (confirmingDelete ? (
                            <>
                                <Button variant="destructive" onClick={() => void removeProject()}>
                                    Confirm delete
                                </Button>
                                <Button variant="ghost" onClick={() => setConfirmingDelete(false)}>
                                    Cancel
                                </Button>
                            </>
                        ) : (
                            <Button variant="outline" onClick={() => setConfirmingDelete(true)}>
                                Delete project
                            </Button>
                        ))}
                </>
            }
        >
            {project.error ? (
                <ErrorNotice message={project.error} onRetry={project.reload} />
            ) : project.loading && !data ? (
                <LoadingNotice />
            ) : data ? (
                <>
                    {confirmingDelete && (
                        <p className="text-sm text-subtle">
                            This deletes the project and its saved files. Its past analyses stay in History.
                        </p>
                    )}

                    {editing && (
                        <ProjectForm
                            initial={{ name: data.name, primary_goal: data.primary_goal ?? "", framework: data.framework ?? "" }}
                            submitLabel="Save changes"
                            onCancel={() => setEditing(false)}
                            onSubmit={async (values) => {
                                await updateProject(projectId, values);
                                setEditing(false);
                                project.reload();
                            }}
                        />
                    )}

                    <section aria-labelledby="project-files-heading" className="flex flex-col gap-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 id="project-files-heading" className="text-lg font-medium text-foreground">
                                Files
                            </h2>
                            <div className="flex gap-3">
                                <input
                                    ref={fileInput}
                                    type="file"
                                    multiple
                                    accept={ACCEPTED_FILE_EXTENSIONS.join(",")}
                                    aria-label="Add files to the project"
                                    className="sr-only"
                                    onChange={(event) => {
                                        const files = Array.from(event.target.files ?? []);
                                        event.target.value = "";
                                        if (files.length > 0) void addFiles(files);
                                    }}
                                />
                                <Button variant="outline" disabled={busy !== null} onClick={() => fileInput.current?.click()}>
                                    {busy === "upload" ? "Saving…" : "Add files"}
                                </Button>
                                <Button disabled={busy !== null || data.files.length === 0} onClick={() => void analyze()}>
                                    {busy === "analyze" ? "Analyzing…" : "Analyze project"}
                                </Button>
                            </div>
                        </div>

                        <details className="rounded-lg border border-line bg-surface-raised px-4 py-3 text-sm" data-testid="project-documents">
                            <summary className="cursor-pointer text-foreground">
                                Judge against your documents{documentIds.length > 0 ? ` (${documentIds.length} chosen)` : " (optional)"}
                            </summary>
                            <div className="mt-3">
                                <DocumentPicker selected={documentIds} onChange={setDocumentIds} />
                            </div>
                        </details>

                        {error && <ErrorNotice message={error} />}
                        {notice && (
                            <p role="status" className="text-sm text-subtle">
                                {notice}
                            </p>
                        )}

                        {data.files.length === 0 ? (
                            <p className="text-sm text-subtle">No files yet. Add the files you want reviewed.</p>
                        ) : (
                            <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised">
                                {data.files.map((file) => (
                                    <li key={file.path} data-testid="project-file-row" className="flex items-center gap-4 px-4 py-2.5">
                                        <span className="min-w-0 flex-1 truncate font-mono text-sm text-foreground">{file.path}</span>
                                        <span className="text-xs text-subtle">{formatFileSize(file.size)}</span>
                                        <button
                                            type="button"
                                            aria-label={`Remove ${file.path}`}
                                            disabled={busy !== null}
                                            onClick={() => void removeFile(file.path)}
                                            className="text-sm text-subtle underline-offset-4 hover:text-destructive hover:underline disabled:opacity-50"
                                        >
                                            Remove
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    {unsaved && <ResultSections result={unsaved} />}

                    <VersionsSection projectId={projectId} refreshKey={filesChanged} onRestored={reloadAfterFileChange} />

                    <section aria-labelledby="project-history-heading" className="flex flex-col gap-3">
                        <h2 id="project-history-heading" className="text-lg font-medium text-foreground">
                            Past analyses
                        </h2>
                        {history.error ? (
                            <ErrorNotice message={history.error} onRetry={history.reload} />
                        ) : history.loading && !history.data ? (
                            <LoadingNotice />
                        ) : (history.data?.items.length ?? 0) === 0 ? (
                            <p className="text-sm text-subtle">Nothing analyzed yet.</p>
                        ) : (
                            <AnalysisList
                                items={history.data!.items}
                                showProject={false}
                                onDelete={async (id) => {
                                    await deleteAnalysis(id);
                                    history.reload();
                                    project.reload();
                                }}
                            />
                        )}
                    </section>
                </>
            ) : null}
        </PageFrame>
    );
}
