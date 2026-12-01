/** Follows a background analysis job until it ends. */

import type { AnalysisStage } from "@/components/new-analysis/analysis-stage";
import {
    ApiError,
    getAnalysisJob,
    getAnalysisJobResult,
    type AnalysisJob,
    type AnalysisJobError,
    type ProjectReviewResult,
} from "@/lib/api";

/** The first check comes quickly, since small reviews can finish in a moment. */
export const FIRST_POLL_MS = 300;
export const POLL_MS = 1500;
/** Checks that may fail in a row (a dropped connection, a busy server) before giving up. */
export const MAX_FAILED_CHECKS = 5;

export const LOST_MESSAGE =
    "The server lost track of this analysis, probably because it restarted. If you're signed in, check History before trying again.";

export class AnalysisFailedError extends Error {
    /** Why each file could not be reviewed, when that is why the analysis failed. */
    files: NonNullable<AnalysisJobError["files"]>;

    constructor(error?: AnalysisJobError) {
        super(error?.message ?? "The analysis failed. Please try again.");
        this.name = "AnalysisFailedError";
        this.files = error?.files ?? [];
    }
}

export class AnalysisCancelledError extends Error {
    constructor() {
        super("This analysis was cancelled.");
        this.name = "AnalysisCancelledError";
    }
}

export function abortError(): DOMException {
    return new DOMException("The analysis is no longer being watched.", "AbortError");
}

export function isOver(job: AnalysisJob): boolean {
    return job.status === "completed" || job.status === "failed" || job.status === "cancelled";
}

function pause(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(abortError());
            return;
        }
        const stop = () => {
            clearTimeout(timer);
            reject(abortError());
        };
        const timer = setTimeout(() => {
            signal?.removeEventListener("abort", stop);
            resolve();
        }, ms);
        signal?.addEventListener("abort", stop, { once: true });
    });
}

/** Runs a read, trying again after failures that may pass: no response at all, or a server error. */
async function readPatiently<T>(read: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    for (let failed = 1; ; failed++) {
        try {
            const value = await read();
            if (signal?.aborted) throw abortError();
            return value;
        } catch (caught) {
            if (signal?.aborted) throw abortError();
            if (caught instanceof ApiError) {
                if (caught.status === 404) throw new ApiError(LOST_MESSAGE, 404, caught.code);
                if (caught.status < 500) throw caught;
            }
            if (failed >= MAX_FAILED_CHECKS) throw caught;
            await pause(POLL_MS, signal);
        }
    }
}

export interface FollowOptions {
    signal?: AbortSignal;
    /** Called with every status received, starting with `started`. */
    onStatus?: (job: AnalysisJob) => void;
}

/** Resolves with the results of a completed job; rejects when it fails, is cancelled or can't be followed. */
export async function followJob(started: AnalysisJob, { signal, onStatus }: FollowOptions = {}): Promise<ProjectReviewResult> {
    let job = started;
    onStatus?.(job);
    let delay = FIRST_POLL_MS;
    while (!isOver(job)) {
        await pause(delay, signal);
        delay = POLL_MS;
        job = await readPatiently(() => getAnalysisJob(started.analysisId, signal), signal);
        onStatus?.(job);
    }
    if (job.status === "failed") throw new AnalysisFailedError(job.error);
    if (job.status === "cancelled") throw new AnalysisCancelledError();
    return readPatiently(() => getAnalysisJobResult(started.analysisId, signal), signal);
}

function formatStageDuration(ms: number): string {
    return ms < 100 ? "<0.1s" : `${(ms / 1000).toFixed(1)}s`;
}

/**
 * The job's stages as the stage list shows them, leaving out steps that don't apply: ones the backend skipped,
 * and ones still pending that it is going to skip (a pasted snippet has no other files; a guest's isn't saved).
 */
export function visibleStages(
    job: AnalysisJob,
    { source, signedIn }: { source: "snippet" | "files"; signedIn: boolean }
): AnalysisStage[] {
    return job.stages
        .filter((stage) => {
            if (stage.status === "skipped") return false;
            if (stage.status !== "pending") return true;
            if (stage.id === "saving") return signedIn;
            return source === "files" || (stage.id !== "relationships" && stage.id !== "project_review");
        })
        .map((stage) => ({
            id: stage.id,
            name: stage.name,
            status: stage.status as AnalysisStage["status"],
            duration: stage.durationMs === undefined ? undefined : formatStageDuration(stage.durationMs),
        }));
}
