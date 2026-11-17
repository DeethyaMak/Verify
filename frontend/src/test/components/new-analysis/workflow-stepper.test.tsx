import { render, screen } from "@testing-library/react";
import { WorkflowStepper } from "@/components/new-analysis/workflow-stepper";

/**
 * TDD tests for WorkflowStepper (FE-04C, subtask 1).
 * Written before implementation — expected to fail (red) until
 * workflow-stepper.tsx exists.
 */
describe("WorkflowStepper", () => {
    it("given currentStep is \"input\", when rendered, then Input is current and Analysis/Results are inactive", () => {
        render(<WorkflowStepper currentStep="input" />);

        expect(screen.getByTestId("workflow-step-input")).toHaveAttribute("aria-current", "step");
        expect(screen.getByTestId("workflow-step-analysis")).not.toHaveAttribute("aria-current");
        expect(screen.getByTestId("workflow-step-results")).not.toHaveAttribute("aria-current");
    });

    it("given currentStep is \"analysis\", when rendered, then only Analysis is current", () => {
        render(<WorkflowStepper currentStep="analysis" />);

        expect(screen.getByTestId("workflow-step-input")).not.toHaveAttribute("aria-current");
        expect(screen.getByTestId("workflow-step-analysis")).toHaveAttribute("aria-current", "step");
        expect(screen.getByTestId("workflow-step-results")).not.toHaveAttribute("aria-current");
    });

    it("given currentStep is \"results\", when rendered, then Input and Analysis are completed and Results is current", () => {
        render(<WorkflowStepper currentStep="results" />);

        expect(screen.getByTestId("workflow-step-input")).toHaveTextContent("(completed)");
        expect(screen.getByTestId("workflow-step-analysis")).toHaveTextContent("(completed)");
        expect(screen.getByTestId("workflow-step-results")).toHaveAttribute("aria-current", "step");
        expect(screen.getByTestId("workflow-step-results")).not.toHaveTextContent("(completed)");
    });

    it("given currentStep is \"input\", when rendered, then no step is marked completed", () => {
        render(<WorkflowStepper currentStep="input" />);

        expect(screen.queryByText(/\(completed\)/)).not.toBeInTheDocument();
    });

    it("given the stepper, when rendered, then it renders connector lines between the three steps", () => {
        render(<WorkflowStepper currentStep="input" />);

        expect(screen.getAllByTestId("workflow-step-connector")).toHaveLength(2);
    });

    it("given the stepper, when rendered, then all three step labels are present", () => {
        render(<WorkflowStepper currentStep="results" />);

        expect(screen.getByText("Input")).toBeInTheDocument();
        expect(screen.getByText("Analysis")).toBeInTheDocument();
        expect(screen.getByText("Results")).toBeInTheDocument();
    });

    /**
     * FE-04H (review fix): labels are now always visible (WorkflowStep no
     * longer hides them below `sm`), so the stepper itself needs to be able
     * to wrap onto multiple lines at narrow widths instead of overflowing.
     */
    it("given the stepper, when rendered, then it can wrap onto multiple lines at narrow widths", () => {
        render(<WorkflowStepper currentStep="input" />);

        expect(screen.getByTestId("workflow-stepper")).toHaveClass("flex-wrap");
    });
});
