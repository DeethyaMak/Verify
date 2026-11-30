import { render, screen } from "@testing-library/react";
import { FlowContext } from "@/components/new-analysis/flow-context";

/**
 * TDD tests for FlowContext (FE-04C, subtask 2).
 * Written before implementation — expected to fail (red) until
 * flow-context.tsx exists.
 */
describe("FlowContext", () => {
    it("given the component, when rendered, then it shows the AI-assisted code audit eyebrow", () => {
        render(<FlowContext currentStep="input" />);

        expect(screen.getByTestId("flow-context")).toHaveTextContent(/ai-assisted code audit/i);
    });

    it("given currentStep is \"input\", when rendered, then the WorkflowStepper shows Input as current", () => {
        render(<FlowContext currentStep="input" />);

        expect(screen.getByTestId("workflow-stepper")).toBeInTheDocument();
        expect(screen.getByTestId("workflow-step-input")).toHaveAttribute("aria-current", "step");
    });

    it("given the component, when rendered, then the eyebrow appears before the stepper", () => {
        render(<FlowContext currentStep="input" />);

        const flowContext = screen.getByTestId("flow-context");
        const stepper = screen.getByTestId("workflow-stepper");
        expect(flowContext.compareDocumentPosition(stepper) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    /**
     * FE-04H: the eyebrow and stepper must wrap instead of overflowing on
     * narrow screens ("Workflow indicator may compact but must remain
     * understandable").
     */
    it("given the component, when rendered, then it allows its children to wrap on narrow screens", () => {
        render(<FlowContext currentStep="input" />);

        expect(screen.getByTestId("flow-context")).toHaveClass("flex-wrap");
    });
});
