/**
 * Optional project metadata the user can supply so Verify can prioritize
 * relevant standards and risks (FE-04E). Owned as page-level React state by
 * `NewAnalysisPage`, which reports it on the `AnalysisDraft`; `lib/api.ts`
 * sends it to the backend.
 */
export type ProjectContext = {
    projectName: string;
    primaryGoal: string;
    framework: string;
};

export const EMPTY_PROJECT_CONTEXT: ProjectContext = {
    projectName: "",
    primaryGoal: "",
    framework: "",
};

/** True when the user filled in at least one field. */
export function hasProjectContext(context: ProjectContext | undefined): context is ProjectContext {
    return !!context && Object.values(context).some((value) => value.trim() !== "");
}

/** The trimmed context to send, or undefined when every field is blank. */
export function contextForRequest(context: ProjectContext | undefined): ProjectContext | undefined {
    if (!hasProjectContext(context)) {
        return undefined;
    }
    return {
        projectName: context.projectName.trim(),
        primaryGoal: context.primaryGoal.trim(),
        framework: context.framework.trim(),
    };
}
