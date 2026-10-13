import { formatFileSize } from "@/components/code-file-upload/file-validation";
import { reviewFile, reviewSnippet, type ReviewResult } from "@/lib/api";
import { LANGUAGE_OPTIONS, type SupportedLanguage } from "@/lib/languages";

/** What the Input stage hands to the Analysis stage. */
export type AnalysisDraft =
    | { source: "snippet"; code: string; language: SupportedLanguage }
    // `files` is modeled as an array for future multi-file support, but the
    // New Analysis page currently enforces single-file uploads
    // (see SINGLE_FILE_LIMITS in new-analysis-page.tsx) and runAnalysis()
    // below only ever sends files[0].
    | { source: "files"; files: File[] };

/** Runs the analysis for a draft. The backend currently reviews one file per request. */
export function runAnalysis(draft: AnalysisDraft, signal?: AbortSignal): Promise<ReviewResult> {
    return draft.source === "snippet"
        ? reviewSnippet(draft.code, draft.language, signal)
        : reviewFile(draft.files[0], signal);
}

/** Short human-readable description of what is being analyzed. */
export function describeDraft(draft: AnalysisDraft): string {
    if (draft.source === "snippet") {
        const lines = draft.code.length === 0 ? 0 : draft.code.split("\n").length;
        const label = LANGUAGE_OPTIONS.find((option) => option.value === draft.language)?.label ?? draft.language;
        return `Pasted snippet · ${lines} ${lines === 1 ? "line" : "lines"} · ${label}`;
    }

    const [first] = draft.files;
    return draft.files.length === 1
        ? `${first.name} · ${formatFileSize(first.size)}`
        : `${draft.files.length} files`;
}
