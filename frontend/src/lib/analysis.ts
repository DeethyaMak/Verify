import { formatFileSize } from "@/components/code-file-upload/file-validation";
import { reviewProject, reviewSnippet, type ProjectReviewResult } from "@/lib/api";
import { LANGUAGE_OPTIONS, type SupportedLanguage } from "@/lib/languages";
import type { ProjectContext } from "@/lib/project-context";

/**
 * What the Input stage hands to the Analysis stage. `context` is the optional
 * project metadata (name, goal, framework); it is left out when the user
 * filled in nothing.
 */
export type AnalysisDraft =
    | { source: "snippet"; code: string; language: SupportedLanguage; context?: ProjectContext }
    | { source: "files"; files: File[]; context?: ProjectContext };

/** Both input paths produce the same shape: one review per file. */
export type AnalysisResult = ProjectReviewResult;

export const SNIPPET_LABEL = "Pasted snippet";

/** Runs the analysis for a draft. */
export async function runAnalysis(draft: AnalysisDraft, signal?: AbortSignal): Promise<AnalysisResult> {
    if (draft.source === "files") {
        return reviewProject(draft.files, signal, draft.context);
    }

    const result = await reviewSnippet(draft.code, draft.language, signal, draft.context);
    return {
        files: [
            {
                path: SNIPPET_LABEL,
                language: draft.language,
                status: "ok",
                error: null,
                summary: result.summary,
                issues: result.issues,
            },
        ],
    };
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
