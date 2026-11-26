import { render, screen } from "@testing-library/react";
import { SeveritySummaryCard } from "@/components/new-analysis/severity-summary-card";

/**
 * TDD tests for FE-05D Subtask 3: a reusable severity summary card styled
 * after docs/issues/Verify — Results Dashboard.png. Severity must be
 * conveyed by visible text (not color alone), per the ticket's
 * accessibility requirement.
 */
describe("SeveritySummaryCard", () => {
    it("shows the severity label, count, and description", () => {
        render(<SeveritySummaryCard severity="error" count={12} description="Immediate remediation" />);

        expect(screen.getByText(/error/i)).toBeInTheDocument();
        expect(screen.getByText("12")).toBeInTheDocument();
        expect(screen.getByText("Immediate remediation")).toBeInTheDocument();
    });

    it("renders a distinct label for each real severity", () => {
        const { rerender } = render(
            <SeveritySummaryCard severity="warning" count={3} description="Resolve before release" />
        );
        expect(screen.getByText(/warning/i)).toBeInTheDocument();

        rerender(<SeveritySummaryCard severity="info" count={0} description="Quality improvements" />);
        expect(screen.getByText(/info/i)).toBeInTheDocument();
        expect(screen.getByText("0")).toBeInTheDocument();
    });

    it("hides its icon from assistive technology, relying on text for severity", () => {
        const { container } = render(
            <SeveritySummaryCard severity="error" count={1} description="Immediate remediation" />
        );

        const icon = container.querySelector("svg");
        expect(icon).toHaveAttribute("aria-hidden", "true");
    });
});
