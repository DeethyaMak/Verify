import { ListChecks, Search } from "lucide-react";

import { AnalysisProgressCard } from "@/components/new-analysis/analysis-progress-card";
import type { AnalysisStage } from "@/components/new-analysis/analysis-stage";
import { AnalysisStageLayout } from "@/components/new-analysis/analysis-stage-layout";
import { AnalysisStatusBadge } from "@/components/new-analysis/analysis-status-badge";
import { LiveAnalysisSidebar } from "@/components/new-analysis/live-analysis-sidebar";

const DEV_PREVIEW_STAGES: AnalysisStage[] = [
    {
        id: "parsing",
        name: "Parsing & indexing",
        description: "Mapped symbols, dependencies, routes, and data models",
        status: "completed",
        duration: "12.4s",
    },
    {
        id: "static-analysis",
        name: "Static analysis",
        description: "Checked data flow, type safety, and error paths",
        status: "completed",
        duration: "28.1s",
    },
    {
        id: "security-review",
        name: "Security review",
        description: "Tracing untrusted input through authentication and database calls",
        status: "running",
    },
    {
        id: "complexity",
        name: "Complexity & maintainability",
        description: "Measuring cognitive complexity and change risk",
        status: "queued",
    },
    {
        id: "standards",
        name: "Standards & best practices",
        description: "Comparing patterns against OWASP and TypeScript guidance",
        status: "pending",
        icon: ListChecks,
    },
    {
        id: "preparing-findings",
        name: "Preparing findings",
        description: "Deduplicating evidence and ranking actionable results",
        status: "pending",
        icon: Search,
    },
];

/**
 * TEMPORARY preview page for FE-05B/FE-05C — not part of either ticket's
 * scope, remove after review. Combines AnalysisProgressCard (FE-05B) and
 * LiveAnalysisSidebar (FE-05C) inside the same AnalysisStageLayout chrome
 * used by the real Analysis page, so both pieces can be visually reviewed
 * together against the reference screenshot.
 */
export function LiveAnalysisSidebarPreviewPage() {
    return (
        <AnalysisStageLayout
            currentStep="analysis"
            title="Analyzing Authentication Service"
            subtitle="Verify is tracing data flow, security boundaries, and maintainability signals across 3 files."
            badge={<AnalysisStatusBadge />}
        >
            <div className="grid gap-6 md:grid-cols-[2.3fr_1fr] md:items-start">
                <AnalysisProgressCard label="Deep analysis" progressPercent={64} stages={DEV_PREVIEW_STAGES} />
                <LiveAnalysisSidebar
                    metrics={{
                        filesIndexed: { completed: 3, total: 3 },
                        linesInspected: 1842,
                        dataFlowPaths: 47,
                        rulesEvaluated: 186,
                    }}
                    trace="Tracing req.body.email → db.query()"
                    project="Authentication Service"
                    framework="Node.js / NestJS"
                    startedAt={new Date()}
                    estimatedRemaining="~38 sec"
                    onCancel={() => { }}
                />
            </div>
        </AnalysisStageLayout>
    );
}
