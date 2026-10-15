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
     * FE-04H: the stepper compacts on narrow screens by visually hiding
     * step labels (keeping them available to assistive tech via the
     * sr-only/not-sr-only pattern) while the numbered badge stays visible,
     * so the indicator remains understandable without causing overflow.
     */
    it("given the step, when rendered, then the label is visually hidden below sm and restored at sm and above", () => {
        render(<WorkflowStep stepNumber={1} label="Input" status="current" />);

        expect(screen.getByText("Input")).toHaveClass("sr-only");
        expect(screen.getByText("Input")).toHaveClass("sm:not-sr-only");
    });
});
