import type { AnalysisJob, AnalysisJobStage } from "@/lib/api";

const STAGES: [AnalysisJobStage["id"], string][] = [
    ["parsing", "Reading files"],
    ["relationships", "Linking related files"],
    ["file_review", "Reviewing files"],
    ["project_review", "Cross-file checks"],
    ["saving", "Saving to history"],
];

/** Stages in order with the given statuses; ones not named are pending. */
export function jobStages(statuses: Partial<Record<AnalysisJobStage["id"], AnalysisJobStage["status"]>> = {}): AnalysisJobStage[] {
    return STAGES.map(([id, name]) => {
        const status = statuses[id] ?? "pending";
        return { id, name, status, ...(status === "completed" ? { durationMs: 1200 } : {}) };
    });
}

export function jobStatus(overrides: Partial<AnalysisJob> = {}): AnalysisJob {
    return {
        analysisId: "job-1",
        status: "queued",
        progressPercent: 0,
        stages: jobStages(),
        metrics: { filesIndexed: 0, totalFiles: 1, linesInspected: 0 },
        ...overrides,
    };
}

export const RUNNING_JOB = jobStatus({
    status: "running",
    progressPercent: 35,
    stages: jobStages({ parsing: "completed", relationships: "completed", file_review: "running" }),
    metrics: { filesIndexed: 3, totalFiles: 3, linesInspected: 1240 },
    estimatedRemainingSeconds: 25,
});
