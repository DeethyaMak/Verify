import type { IssueSeverity, ReviewIssue, ReviewResult } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface AnalysisResultsProps {
    result: ReviewResult;
}

const SEVERITY_ORDER: Record<IssueSeverity, number> = { error: 0, warning: 1, info: 2 };

const SEVERITY_STYLES: Record<IssueSeverity, string> = {
    error: "border-destructive/30 bg-destructive/10 text-destructive",
    warning: "border-warning/30 bg-warning/10 text-warning",
    info: "border-brand/30 bg-brand/10 text-brand-soft",
};

function sortIssues(issues: ReviewIssue[]): ReviewIssue[] {
    return [...issues].sort(
        (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.line - b.line
    );
}

export function AnalysisResults({ result }: AnalysisResultsProps) {
    const issues = sortIssues(result.issues);

    return (
        <section
            data-testid="analysis-results"
            className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6"
        >
            <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[17px] font-medium text-foreground">Findings</h2>
                <span className="text-xs text-subtle">
                    {issues.length} {issues.length === 1 ? "issue" : "issues"}
                </span>
            </div>
            <p className="text-sm text-muted-foreground">{result.summary}</p>
            {issues.length === 0 ? (
                <p className="text-sm text-foreground">No issues found.</p>
            ) : (
                <ul aria-label="Issues" className="flex flex-col gap-3">
                    {issues.map((issue, index) => (
                        <li
                            key={`${issue.line}:${issue.category}:${index}`}
                            className="rounded-lg border border-line bg-surface-raised p-3"
                        >
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span
                                    className={cn(
                                        "rounded-full border px-2 py-0.5 font-medium uppercase tracking-wide",
                                        SEVERITY_STYLES[issue.severity]
                                    )}
                                >
                                    {issue.severity}
                                </span>
                                <span className="font-mono text-brand-cool">{issue.category}</span>
                                <span className="text-subtle">Line {issue.line}</span>
                            </div>
                            <p className="mt-2 text-sm text-foreground">{issue.message}</p>
                            {issue.suggestion ? (
                                <p className="mt-1 text-sm text-muted-foreground">
                                    <span className="font-medium">Suggestion: </span>
                                    {issue.suggestion}
                                </p>
                            ) : null}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
