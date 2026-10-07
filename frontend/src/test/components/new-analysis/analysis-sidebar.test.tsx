import { render, screen } from "@testing-library/react";
import { AnalysisSidebar } from "@/components/new-analysis/analysis-sidebar";

/**
 * TDD tests for AnalysisSidebar (FE-04A, subtask 3).
 * Verifies the sidebar composes the ProjectContextCard and AnalysisReadyCard
 * placeholders, with content independent of the selected input method
 * (see FE-04A Scope Clarifications).
 * Written before implementation — expected to fail (red) until the sidebar
 * is updated in analysis-sidebar.tsx.
 */
describe("AnalysisSidebar", () => {
    it("given the component, when rendered standalone, then it renders its container without errors", () => {
        render(<AnalysisSidebar />);

        expect(screen.getByTestId("analysis-sidebar")).toBeInTheDocument();
    });

    it("given the sidebar, when rendered, then it shows the ProjectContextCard and AnalysisReadyCard placeholders", () => {
        render(<AnalysisSidebar />);

        expect(screen.getByTestId("project-context-card")).toBeInTheDocument();
        expect(screen.getByTestId("analysis-ready-card")).toBeInTheDocument();
    });

    it("given the sidebar, when rendered, then ProjectContextCard appears before AnalysisReadyCard", () => {
        render(<AnalysisSidebar />);

        const projectContextCard = screen.getByTestId("project-context-card");
        const analysisReadyCard = screen.getByTestId("analysis-ready-card");
        expect(
            projectContextCard.compareDocumentPosition(analysisReadyCard) &
            Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });
});
