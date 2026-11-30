import { render, screen } from "@testing-library/react";
import { WorkflowStep } from "@/components/new-analysis/workflow-step";

/**
 * TDD tests for WorkflowStep (FE-04C, subtask 1).
 * Written before implementation — expected to fail (red) until
 * workflow-step.tsx exists.
 */
describe("WorkflowStep", () => {
    it("given status is \"current\", when rendered, then it exposes aria-current=\"step\"", () => {
        render(<WorkflowStep stepNumber={1} label="Input" status="current" />);

        const step = screen.getByTestId("workflow-step-input");
        expect(step).toHaveAttribute("aria-current", "step");
    });

    it("given status is \"inactive\", when rendered, then it does not expose aria-current", () => {
        render(<WorkflowStep stepNumber={2} label="Analysis" status="inactive" />);

        const step = screen.getByTestId("workflow-step-analysis");
        expect(step).not.toHaveAttribute("aria-current");
    });

    it("given the step, when rendered, then it shows the step number and label as text (not color alone)", () => {
        render(<WorkflowStep stepNumber={3} label="Results" status="inactive" />);

        const step = screen.getByTestId("workflow-step-results");
        expect(step).toHaveTextContent("3");
        expect(step).toHaveTextContent("Results");
    });

    it("given status is \"completed\", when rendered, then it announces completion without aria-current", () => {
        render(<WorkflowStep stepNumber={1} label="Input" status="completed" />);

        const step = screen.getByTestId("workflow-step-input");
        expect(step).not.toHaveAttribute("aria-current");
        expect(step).toHaveTextContent("1 (completed)");
        expect(step).toHaveTextContent("Input");
    });

    /**
     * FE-04H (review fix): hiding the label below `sm` (sr-only/not-sr-only)
     * was reconsidered — the ticket requires the workflow indicator to
     * "remain understandable" at every width, and hiding it entirely on
     * narrow screens left only a bare numbered circle. The label must stay
     * visible at all widths; overflow is handled by letting the stepper
     * wrap instead (see WorkflowStepper), consistent with the approach
     * taken for InputMethodTabs.
     */
    it("given the step, when rendered, then the label is always visible, never hidden", () => {
        render(<WorkflowStep stepNumber={1} label="Input" status="current" />);

        expect(screen.getByText("Input")).not.toHaveClass("sr-only");
    });
});
