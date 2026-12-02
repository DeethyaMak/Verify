import { FixAction, type FixContext } from "@/components/fixes/fix-action";
import { SEVERITY_ORDER, SeverityChip } from "@/components/new-analysis/severity-chip";
import { VerificationChip } from "@/components/new-analysis/verification-chip";
import type { AnalysisResult } from "@/lib/analysis";
import type { FileReview, ReviewIssue } from "@/lib/api";
import { fileAnchorId, jumpToFile } from "@/lib/file-anchor";

export interface AnalysisResultsProps {
    result: AnalysisResult;
    /** When set, each issue offers a fix that edits this project's saved file. */
    fixContext?: FixContext;
}

/** Files expanded by default when the project is small; larger ones start collapsed. */
const AUTO_EXPAND_FILE_COUNT = 3;

function sortIssues(issues: ReviewIssue[]): ReviewIssue[] {
    return [...issues].sort(
        (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.line - b.line
    );
}

function plural(count: number, word: string) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function FileLink({ path, children }: { path: string; children?: React.ReactNode }) {
    return (
        <button
            type="button"
            onClick={() => jumpToFile(path)}
            className="font-mono text-brand-cool underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
            {children ?? path}
        </button>
    );
}

function FileSummaryBadges({ file }: { file: FileReview }) {
    if (file.status === "error") {
        return <SeverityChip severity="error">Failed</SeverityChip>;
    }
    if (file.issues.length === 0) {
        return <span className="text-xs text-subtle">No issues</span>;
    }

    return (
        <>
            {(["error", "warning", "info"] as const).map((severity) => {
                const count = file.issues.filter((issue) => issue.severity === severity).length;
                return count > 0 ? (
                    <SeverityChip key={severity} severity={severity}>
                        {count} {severity}
                    </SeverityChip>
                ) : null;
            })}
        </>
    );
}

function FileSection({
    file,
    defaultOpen,
    fixContext,
}: {
    file: FileReview;
    defaultOpen: boolean;
    fixContext?: FixContext;
}) {
    const issues = sortIssues(file.issues);

    return (
        <details
            id={fileAnchorId(file.path)}
            tabIndex={-1}
            open={defaultOpen}
            data-testid="file-review"
            className="rounded-lg border border-line bg-surface-raised"
        >
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3 text-sm">
                <span className="break-all font-mono text-foreground">{file.path}</span>
                {file.language ? <span className="font-mono text-xs text-brand-cool">{file.language}</span> : null}
                <span className="ml-auto flex flex-wrap items-center gap-2">
                    <FileSummaryBadges file={file} />
                </span>
            </summary>

            <div className="flex flex-col gap-3 border-t border-line px-4 py-3">
                {file.related && file.related.length > 0 ? (
                    <div data-testid="file-related" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-subtle">
                        <span>Related files:</span>
                        {file.related.map((ref) => (
                            <span key={`${ref.direction}:${ref.path}`}>
                                {ref.direction === "imports" ? "imports " : "imported by "}
                                <FileLink path={ref.path} />
                            </span>
                        ))}
                    </div>
                ) : null}
                {file.status === "error" ? (
                    <p data-testid="file-error" className="text-sm text-destructive">
                        {file.error ?? "This file could not be reviewed."}
                    </p>
                ) : (
                    <>
                        {file.summary ? <p className="text-sm text-muted-foreground">{file.summary}</p> : null}
                        {issues.length === 0 ? (
                            <p className="text-sm text-foreground">No issues found.</p>
                        ) : (
                            <ul aria-label={`Issues in ${file.path}`} className="flex flex-col gap-3">
                                {issues.map((issue, index) => (
                                    <li
                                        key={`${issue.line}:${issue.category}:${index}`}
                                        className="rounded-lg border border-line bg-surface p-3"
                                    >
                                        <div className="flex flex-wrap items-center gap-2 text-xs">
                                            <SeverityChip severity={issue.severity}>{issue.severity}</SeverityChip>
                                            <span className="font-mono text-brand-cool">{issue.category}</span>
                                            <span className="text-subtle">Line {issue.line}</span>
                                            <VerificationChip status={issue.verificationStatus} />
                                        </div>
                                        <p className="mt-2 text-sm text-foreground">{issue.message}</p>
                                        {issue.suggestion ? (
                                            <p className="mt-1 text-sm text-muted-foreground">
                                                <span className="font-medium">Suggestion: </span>
                                                {issue.suggestion}
                                            </p>
                                        ) : null}
                                        {issue.related_locations && issue.related_locations.length > 0 ? (
                                            <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                                                <span className="font-medium">Also involves:</span>
                                                {issue.related_locations.map((location) => (
                                                    <FileLink key={`${location.file}:${location.line}`} path={location.file}>
                                                        {location.file}
                                                        {location.line ? `:${location.line}` : ""}
                                                    </FileLink>
                                                ))}
                                            </p>
                                        ) : null}
                                        {fixContext ? <FixAction context={fixContext} path={file.path} issue={issue} /> : null}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </>
                )}
            </div>
        </details>
    );
}

/** Findings grouped by file; a file that failed to review shows its error instead. */
export function AnalysisResults({ result, fixContext }: AnalysisResultsProps) {
    const totalIssues = result.files.reduce((total, file) => total + file.issues.length, 0);
    const expandAll = result.files.length <= AUTO_EXPAND_FILE_COUNT;

    return (
        <section
            data-testid="analysis-results"
            className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6"
        >
            <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[17px] font-medium text-foreground">Findings</h2>
                <span className="text-xs text-subtle">
                    {plural(result.files.length, "file")} · {plural(totalIssues, "issue")}
                </span>
            </div>
            <div className="flex flex-col gap-3">
                {result.files.map((file) => (
                    <FileSection
                        key={file.path}
                        file={file}
                        defaultOpen={expandAll || file.status === "error"}
                        fixContext={fixContext}
                    />
                ))}
            </div>
        </section>
    );
}
