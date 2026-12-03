import { SEVERITY_ORDER, SeverityChip } from "@/components/new-analysis/severity-chip";
import { VerificationChip } from "@/components/new-analysis/verification-chip";
import type { IssueSeverity, ProjectFindings, ProjectIssue } from "@/lib/api";
import { jumpToFile } from "@/lib/file-anchor";

export interface ProjectFindingsPanelProps {
    project: ProjectFindings | null | undefined;
}

const SEVERITIES: IssueSeverity[] = ["error", "warning", "info"];

function sortIssues(issues: ProjectIssue[]): ProjectIssue[] {
    return [...issues].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

function plural(count: number, word: string) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/**
 * Problems that span several files, plus project-wide totals. Hidden when there is nothing beyond a
 * single file's own results (a lone file has no cross-file findings to show).
 */
export function ProjectFindingsPanel({ project }: ProjectFindingsPanelProps) {
    if (!project) {
        return null;
    }

    const { stats, summary } = project;
    const issues = sortIssues(project.issues);
    if (stats.total_files < 2 && issues.length === 0 && !summary) {
        return null;
    }

    return (
        <section
            data-testid="project-findings"
            className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6"
        >
            <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="text-[17px] font-medium text-foreground">Project findings</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
                    <span>
                        {plural(stats.total_files, "file")} · {plural(stats.total_issues, "issue")} in total
                    </span>
                    {SEVERITIES.filter((severity) => (stats.issues_by_severity[severity] ?? 0) > 0).map((severity) => (
                        <SeverityChip key={severity} severity={severity}>
                            {stats.issues_by_severity[severity]} {severity}
                        </SeverityChip>
                    ))}
                    {stats.failed_files > 0 ? <span>{stats.failed_files} could not be reviewed</span> : null}
                </div>
            </div>

            {summary ? <p className="text-sm text-muted-foreground">{summary}</p> : null}

            {issues.length === 0 ? (
                <p className="text-sm text-foreground">No cross-file issues found.</p>
            ) : (
                <ul aria-label="Cross-file issues" className="flex flex-col gap-3">
                    {issues.map((issue, index) => (
                        <li
                            key={`${issue.category}:${issue.files.join(",")}:${index}`}
                            data-testid="project-issue"
                            className="rounded-lg border border-line bg-surface-raised p-3"
                        >
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <SeverityChip severity={issue.severity}>{issue.severity}</SeverityChip>
                                <span className="font-mono text-brand-cool">{issue.category}</span>
                                <span className="text-subtle">{issue.origin === "static" ? "Static check" : "Model"}</span>
                                <VerificationChip status={issue.verificationStatus} />
                            </div>
                            <p className="mt-2 text-sm text-foreground">{issue.message}</p>
                            {issue.suggestion ? (
                                <p className="mt-1 text-sm text-muted-foreground">
                                    <span className="font-medium">Suggestion: </span>
                                    {issue.suggestion}
                                </p>
                            ) : null}
                            <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                                <span className="font-medium">Files:</span>
                                {issue.files.map((path) => (
                                    <button
                                        key={path}
                                        type="button"
                                        onClick={() => jumpToFile(path)}
                                        className="font-mono text-brand-cool underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                        {path}
                                    </button>
                                ))}
                            </p>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
