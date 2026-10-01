import { render, screen } from "@testing-library/react";
import { AnalysisInputWorkspace } from "@/components/new-analysis/analysis-input-workspace";

/**
 * TDD tests for AnalysisInputWorkspace (FE-04A, subtask 1).
 * Subtask 1 only establishes the workspace container for the desktop
 * layout; InputMethodTabs and the active input (CodeSnippetInput / the
 * FileUploadPanel placeholder) are added in subtask 2.
 * Written before implementation — expected to fail (red) until
 * analysis-input-workspace.tsx exists.
 */
describe("AnalysisInputWorkspace", () => {
    it("given the component, when rendered standalone, then it renders its container without errors", () => {
        render(<AnalysisInputWorkspace />);

        expect(screen.getByTestId("analysis-input-workspace")).toBeInTheDocument();
    });
});
