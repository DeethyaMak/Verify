import { render, screen } from "@testing-library/react";
import { AnalysisStatusBadge } from "@/components/new-analysis/analysis-status-badge";

/**
 * TDD tests for AnalysisStatusBadge (FE-05A, subtask 1).
 * Written before implementation — expected to fail (red) until
 * analysis-status-badge.tsx exists.
 */
describe("AnalysisStatusBadge", () => {
    it("given the badge, when rendered, then it shows the Analysis in progress copy", () => {
        render(<AnalysisStatusBadge />);

        expect(screen.getByTestId("analysis-status-badge")).toHaveTextContent(/analysis in progress/i);
    });

    it("given the badge, when rendered, then status is communicated by an icon as well as text and color", () => {
        render(<AnalysisStatusBadge />);

        const badge = screen.getByTestId("analysis-status-badge");
        const icon = badge.querySelector("svg[aria-hidden='true']");
        expect(icon).toBeInTheDocument();
    });

    /**
     * FE-05A Scope Decision 5: this badge replaces PrivacyBadge on the Analysis
     * stage, so it must use a visually distinct (non-success-green) color token.
     */
    it("given the badge, when rendered, then it uses the brand accent rather than PrivacyBadge's success color", () => {
        render(<AnalysisStatusBadge />);

        const badge = screen.getByTestId("analysis-status-badge");
        expect(badge.className).toMatch(/brand/);
        expect(badge.className).not.toMatch(/success/);
    });
});
