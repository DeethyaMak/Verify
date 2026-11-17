import type { AnalysisResult } from "@/lib/analysis";
import type { FixIssueRef } from "@/lib/api";

/** The findings of a result, named the way the backend finds fixes for them. `pathOf` maps a reviewed path to
 * the saved file's path. Files that failed to review have no findings. */
export function issuesToFix(result: AnalysisResult, pathOf: (path: string) => string = (path) => path): FixIssueRef[] {
    return result.files
        .filter((file) => file.status === "ok")
        .flatMap((file) =>
            file.issues.map((issue) => ({
                path: pathOf(file.path),
                line: issue.line,
                category: issue.category,
                message: issue.message,
            }))
        );
}
