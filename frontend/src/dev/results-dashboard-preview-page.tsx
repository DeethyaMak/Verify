import { Download, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "@/components/auth/auth-context";
import { AnalysisCompleteBadge } from "@/components/new-analysis/analysis-complete-badge";
import { ReferenceNotice } from "@/components/documents/reference-notice";
import { FixAction, type FixContext } from "@/components/fixes/fix-action";
import { FixAll } from "@/components/fixes/fix-all";
import { AnalysisStageLayout } from "@/components/new-analysis/analysis-stage-layout";
import { SaveToProject } from "@/components/new-analysis/save-to-project";
import { RelationsPanel } from "@/components/new-analysis/relations-panel";
import { SeverityChip } from "@/components/new-analysis/severity-chip";
import { SeveritySummary } from "@/components/new-analysis/severity-summary";
import { CategoriesPanel } from "@/components/new-analysis/categories-panel";
import { VerificationStatusPanel } from "@/components/new-analysis/verification-status-panel";
import { Button } from "@/components/ui/button";
import {
    analyzedFileCount,
    describeDraft,
    formatCompletedAt,
    formatDuration,
    severityCounts,
    totalFindingsCount,
    type AnalysisDraft,
    type AnalysisResult,
} from "@/lib/analysis";
import type { FileReview, ReviewIssue } from "@/lib/api";
import { issuesToFix } from "@/lib/fix-issues";
import { getDefaultFileName } from "@/lib/languages";

function plural(count: number, word: string) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
}

const SEVERITY_RANK = { error: 0, warning: 1, info: 2 } as const;

/**
 * PREVIEW-ONLY merge of "Project findings" + "Findings" (per-file) into a
 * single panel, styled like "Project findings" but listing every file's
 * issues (with Suggest fix, same as the real per-file panel). Exists only
 * for this temporary dashboard preview; the real ResultsPage is untouched
 * and still renders both panels separately.
 */
function MergedFindingsPanel({ result, fixContext }: { result: AnalysisResult; fixContext?: FixContext }) {
    const stats = result.project?.stats;
    const totalFiles = stats?.total_files ?? result.files.length;
    const totalIssues = totalFindingsCount(result);
    const bySeverity = severityCounts(result);
    const summary = result.project?.summary;

    const rows = useMemo(() => {
        const all: { file: FileReview; issue: ReviewIssue }[] = [];
        for (const file of result.files) {
            for (const issue of file.issues) {
                all.push({ file, issue });
            }
        }
        return all.sort(
            (a, b) => SEVERITY_RANK[a.issue.severity] - SEVERITY_RANK[b.issue.severity] || a.issue.line - b.issue.line
        );
    }, [result.files]);

    return (
        <section data-testid="findings-panel-preview" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="text-[17px] font-medium text-foreground">Findings</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
                    <span>
                        {plural(totalFiles, "file")} · {plural(totalIssues, "issue")} in total
                    </span>
                    {(["error", "warning", "info"] as const)
                        .filter((severity) => bySeverity[severity] > 0)
                        .map((severity) => (
                            <SeverityChip key={severity} severity={severity}>
                                {bySeverity[severity]} {severity}
                            </SeverityChip>
                        ))}
                </div>
            </div>

            {summary ? <p className="text-sm text-muted-foreground">{summary}</p> : null}

            {rows.length === 0 ? (
                <p className="text-sm text-foreground">No issues found.</p>
            ) : (
                <ul aria-label="Issues" className="flex flex-col gap-3">
                    {rows.map(({ file, issue }, index) => (
                        <li
                            key={`${file.path}:${issue.line}:${index}`}
                            data-testid="finding-row"
                            className="rounded-lg border border-line bg-surface-raised p-3"
                        >
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <SeverityChip severity={issue.severity}>{issue.severity}</SeverityChip>
                                <span className="font-mono text-brand-cool">{issue.category}</span>
                                <span className="text-subtle">
                                    {file.path}:{issue.line}
                                </span>
                            </div>
                            <p className="mt-2 text-sm text-foreground">{issue.message}</p>
                            {issue.suggestion ? (
                                <p className="mt-1 text-sm text-muted-foreground">
                                    <span className="font-medium">Suggestion: </span>
                                    {issue.suggestion}
                                </p>
                            ) : null}
                            {fixContext ? <FixAction context={fixContext} path={file.path} issue={issue} /> : null}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

const draft: AnalysisDraft = {
    source: "snippet",
    code: Array.from({ length: 48 }, (_, index) => `const previewLine${index + 1} = true;`).join("\n"),
    language: "typescript",
    context: {
        projectName: "Authentication Service",
        primaryGoal: "Secure authentication and session handling",
        framework: "Node.js / NestJS",
    },
};

const result: AnalysisResult = {
    files: [
        {
            path: "src/auth/auth.service.ts",
            language: "typescript",
            status: "ok",
            error: null,
            summary: "Authentication flow contains one high-risk token validation issue and several maintainability concerns.",
            issues: [
                {
                    line: 42,
                    category: "security",
                    severity: "error",
                    message: "JWT verification does not validate the expected audience claim.",
                    suggestion: "Pass an explicit audience allowlist to the JWT verification options.",
                },
                {
                    line: 58,
                    category: "reliability",
                    severity: "warning",
                    message: "A database call is retried without a bounded timeout.",
                    suggestion: "Add a timeout and constrain retry behavior.",
                },
                {
                    line: 71,
                    category: "standards",
                    severity: "info",
                    message: "The refresh-token branch repeats session cleanup logic.",
                    suggestion: null,
                },
            ],
        },
        {
            path: "src/auth/auth.controller.ts",
            language: "typescript",
            status: "ok",
            error: null,
            summary: "Input validation is generally consistent; one password-reset route lacks rate-limit context.",
            issues: [
                {
                    line: 26,
                    category: "security",
                    severity: "warning",
                    message: "Password-reset requests are not explicitly associated with a rate-limit policy.",
                    suggestion: "Apply the existing brute-force rate-limit middleware to this route.",
                },
            ],
        },
        {
            path: "src/session/session.store.ts",
            language: "typescript",
            status: "ok",
            error: null,
            summary: "Session storage is clean with no blocking issues found.",
            issues: [],
        },
    ],
    graph: {
        nodes: [
            { path: "src/auth/auth.service.ts", language: "typescript", line_count: 184, function_count: 12, class_count: 1, max_complexity: 8, issue_counts: { error: 1, warning: 1, info: 1 } },
            { path: "src/auth/auth.controller.ts", language: "typescript", line_count: 96, function_count: 8, class_count: 1, max_complexity: 5, issue_counts: { error: 0, warning: 1, info: 0 } },
            { path: "src/session/session.store.ts", language: "typescript", line_count: 72, function_count: 5, class_count: 1, max_complexity: 3, issue_counts: { error: 0, warning: 0, info: 0 } },
        ],
        edges: [
            { source: "src/auth/auth.controller.ts", target: "src/auth/auth.service.ts", kind: "static", names: ["AuthService"], line: 14 },
            { source: "src/auth/auth.service.ts", target: "src/session/session.store.ts", kind: "static", names: ["SessionStore"], line: 31 },
        ],
        cycles: [],
        clusters: [["src/auth/auth.controller.ts", "src/auth/auth.service.ts", "src/session/session.store.ts"]],
        unresolved: {},
    },
    // No separate cross-file `issues` here (preview-only): the merged panel
    // above already covers every issue via the per-file list, so project
    // findings aren't duplicated. `stats`/`summary` still drive the header.
    project: {
        summary: "The analysis found 4 issues in 3 files. Most findings are confined to authentication and session handling.",
        stats: {
            total_files: 3,
            failed_files: 0,
            total_issues: 4,
            issues_by_severity: { error: 1, warning: 2, info: 1 },
            issues_by_category: { security: 2, reliability: 1, standards: 1 },
        },
        issues: [],
    },
};

export function ResultsDashboardPreviewPage() {
    const { status, configured } = useAuth();
    const [savedProjectId, setSavedProjectId] = useState<string | null>(null);
    const completedAt = new Date();
    const startedAt = new Date(completedAt.getTime() - 112_000);

    const fixContext = useMemo<FixContext | undefined>(() => {
        if (!savedProjectId) return undefined;
        const pathOf = draft.source === "snippet" ? () => getDefaultFileName(draft.language) : undefined;
        return { projectId: savedProjectId, pathOf };
    }, [savedProjectId]);

    const title = draft.context.projectName.trim() || "Analysis Results";
    const metadataParts = [
        `${plural(totalFindingsCount(result), "finding")} across ${plural(analyzedFileCount(result), "file")}`,
        describeDraft(draft),
        `completed ${formatCompletedAt(completedAt)}`,
        formatDuration(completedAt.getTime() - startedAt.getTime()),
    ];
    const subtitle = `${metadataParts.join(" · ")}.`;

    return (
        <AnalysisStageLayout
            currentStep="results"
            title={title}
            subtitle={subtitle}
            badge={<AnalysisCompleteBadge />}
            actions={
                <>
                    <Button variant="outline" onClick={() => undefined}>
                        <Download aria-hidden="true" />
                        Export report
                    </Button>
                    <Button onClick={() => undefined}>
                        <Plus aria-hidden="true" />
                        New analysis
                    </Button>
                </>
            }
        >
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
                    <MergedFindingsPanel result={result} fixContext={fixContext} />
                    <RelationsPanel graph={result.graph} />
                </div>
                <div className="flex flex-col gap-6">
                    <VerificationStatusPanel counts={{ verified: 18, review: 4, unverified: 2 }} />
                    <CategoriesPanel counts={{ security: 8, logic: 6, complexity: 5, performance: 3, best_practice: 2 }} />
                </div>
            </div>
        </AnalysisStageLayout>
    );
}
