import { formatFileSize } from "@/components/code-file-upload/file-validation";
import { abortError, followJob, isOver, type FollowOptions } from "@/lib/analysis-job";
import {
    ApiError,
    cancelAnalysisJob,
    startProjectJob,
    startSnippetJob,
    type AnalysisJob,
    type IssueSeverity,
    type ProjectReviewResult,
} from "@/lib/api";
import { LANGUAGE_OPTIONS, type SupportedLanguage } from "@/lib/languages";
import type { ProjectContext } from "@/lib/project-context";

/**
 * What the Input stage hands to the Analysis stage. Both variants carry the
 * page-level `context` (FE-04E project context, FE-04G orchestration).
 * `runAnalysis` passes it to the review endpoints, which send it only when at
 * least one field is filled in.
 */
export type AnalysisDraft =
    | { source: "snippet"; code: string; language: SupportedLanguage; context: ProjectContext; documentIds?: string[] }
    // `files` is modeled as an array to support multiple files; reviewProject()
    // below sends every file in the array, not just the first.
    | { source: "files"; files: File[]; context: ProjectContext; documentIds?: string[] };

/** Both input paths produce the same shape: one review per file. */
export type AnalysisResult = ProjectReviewResult;

export const SNIPPET_LABEL = "Pasted snippet";

export interface RunOptions extends FollowOptions {
    /**
     * Asked when the signal aborts: whether the backend job should be cancelled too, rather than only no longer
     * watched. By default it keeps running.
     */
    cancelOnAbort?: () => boolean;
}

/** Starts a background analysis for a draft and follows it to its results. */
export async function runAnalysis(draft: AnalysisDraft, options: RunOptions = {}): Promise<AnalysisResult> {
    const { signal, onStatus, cancelOnAbort } = options;
    if (signal?.aborted) throw abortError();

    const started =
        draft.source === "files"
            ? await startProjectJob(draft.files, draft.context, draft.documentIds)
            : await startSnippetJob(draft.code, draft.language, draft.context, draft.documentIds);

    const stopBackend = () => {
        // Best effort: if it fails, the job finishes on its own and the backend forgets it later.
        void cancelAnalysisJob(started.analysisId).catch(() => {});
    };
    const abandoned = () => {
        if (cancelOnAbort?.()) stopBackend();
    };
    if (signal?.aborted) {
        abandoned(); // abandoned while it was being started; only now is there an id to cancel
        throw abortError();
    }
    signal?.addEventListener("abort", abandoned, { once: true });

    let latest: AnalysisJob = started;
    try {
        return await followJob(started, {
            signal,
            onStatus: (job) => {
                latest = job;
                onStatus?.(job);
            },
        });
    } catch (caught) {
        const lost = caught instanceof ApiError && caught.status === 404;
        // Giving up on a job that may still be running: stop it, so trying again doesn't run the review twice.
        if (!signal?.aborted && !isOver(latest) && !lost) stopBackend();
        throw caught;
    } finally {
        signal?.removeEventListener("abort", abandoned);
    }
}

/** Short human-readable description of what is being analyzed. */
export function describeDraft(draft: AnalysisDraft): string {
    if (draft.source === "snippet") {
        const lines = draft.code.length === 0 ? 0 : draft.code.split("\n").length;
        const label = LANGUAGE_OPTIONS.find((option) => option.value === draft.language)?.label ?? draft.language;
        return `${SNIPPET_LABEL} · ${lines} ${lines === 1 ? "line" : "lines"} · ${label}`;
    }

    const [first] = draft.files;
    return draft.files.length === 1
        ? `${first.name} · ${formatFileSize(first.size)}`
        : `${draft.files.length} files`;
}

/**
 * Total findings for a result (FE-05D Results header). Uses the real
 * project-wide total when a project-level pass ran (it already combines
 * per-file and cross-file issues), otherwise counts per-file issues.
 */
export function totalFindingsCount(result: AnalysisResult): number {
    if (result.project) {
        return result.project.stats.total_issues;
    }
    return result.files.reduce((total, file) => total + file.issues.length, 0);
}

/** Number of files covered by a result, preferring the real project-wide stat when available. */
export function analyzedFileCount(result: AnalysisResult): number {
    return result.project?.stats.total_files ?? result.files.length;
}

/**
 * Per-severity finding counts for a result (FE-05D Severity Summary). Uses
 * the real project-wide breakdown when a project-level pass ran, otherwise
 * counts per-file issues by severity. Always has an entry for all three
 * real severities, defaulting to 0 rather than omitting one.
 */
export function severityCounts(result: AnalysisResult): Record<IssueSeverity, number> {
    const counts: Record<IssueSeverity, number> = { error: 0, warning: 0, info: 0 };
    if (result.project) {
        for (const severity of Object.keys(counts) as IssueSeverity[]) {
            counts[severity] = result.project.stats.issues_by_severity[severity] ?? 0;
        }
        return counts;
    }
    for (const file of result.files) {
        for (const issue of file.issues) {
            counts[issue.severity] += 1;
        }
    }
    return counts;
}

/** "Nov 25 at 10:44 AM" for a real completion timestamp. Deterministic from `date` alone (no reliance on "today"). */
export function formatCompletedAt(date: Date): string {
    const day = date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    return `${day} at ${time}`;
}

/** "1m 52s", "45s", or "2h 3m" for a real duration in milliseconds. */
export function formatDuration(durationMs: number): string {
    const totalSeconds = Math.max(0, Math.round(durationMs / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) {
        return `${hours}h ${minutes}m`;
    }
    if (minutes > 0) {
        return `${minutes}m ${seconds}s`;
    }
    return `${seconds}s`;
}
