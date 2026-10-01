import { render, screen } from "@testing-library/react";
import { AnalysisPageHeader } from "@/components/new-analysis/analysis-page-header";

/**
 * TDD tests for AnalysisPageHeader (FE-04A, subtask 1).
 * Written before implementation — expected to fail (red) until
 * analysis-page-header.tsx exists.
 */
describe("AnalysisPageHeader", () => {
    it("given the component, when rendered, then it shows the New Analysis page title", () => {
        render(<AnalysisPageHeader />);

        expect(screen.getByTestId("analysis-page-header")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: /new analysis/i })).toBeInTheDocument();
    });

    it("given the component, when rendered, then it shows a supporting description", () => {
        render(<AnalysisPageHeader />);

        expect(screen.getByTestId("analysis-page-header")).toHaveTextContent(
            /provide code|context|analysis/i
        );
    });
});
