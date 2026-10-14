/**
 * Optional project metadata the user can supply so Verify can prioritize
 * relevant standards and risks (FE-04E). Owned as page-level React state by
 * `NewAnalysisPage`; submitting it to the backend is FE-04G's
 * responsibility, not this type's or any FE-04E component's.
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
