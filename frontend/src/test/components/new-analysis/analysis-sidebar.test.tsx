import { render, screen } from "@testing-library/react";
import { AnalysisSidebar } from "@/components/new-analysis/analysis-sidebar";

/**
 * TDD tests for AnalysisSidebar (FE-04A, subtask 1).
 * Subtask 1 only establishes the sidebar container for the desktop layout;
 * ProjectContextCard and AnalysisReadyCard placeholders are added in
 * subtask 3.
 * Written before implementation — expected to fail (red) until
 * analysis-sidebar.tsx exists.
 */
describe("AnalysisSidebar", () => {
    it("given the component, when rendered standalone, then it renders its container without errors", () => {
        render(<AnalysisSidebar />);

        expect(screen.getByTestId("analysis-sidebar")).toBeInTheDocument();
    });
});
