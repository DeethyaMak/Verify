import { render, screen } from "@testing-library/react";
import { AnalysisReadyCard } from "@/components/new-analysis/analysis-ready-card";

/**
 * TDD tests for AnalysisReadyCard (FE-04A, subtask 3).
 * Built as a layout placeholder preserving the approved card footprint —
 * no real readiness logic, status, or CTA behavior yet (see FE-04A Scope
 * Clarifications).
 * Written before implementation — expected to fail (red) until
 * analysis-ready-card.tsx exists.
 */
describe("AnalysisReadyCard", () => {
    it("given the component, when rendered, then it renders its placeholder container", () => {
        render(<AnalysisReadyCard />);

        expect(screen.getByTestId("analysis-ready-card")).toBeInTheDocument();
    });
});
