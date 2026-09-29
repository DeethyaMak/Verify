import { render, screen } from "@testing-library/react";
import { ValidationMessage } from "@/components/code-snippet-input/validation-message";

/**
 * TDD tests for ValidationMessage (FE-02C, subtask 2). Presentational,
 * reusable inline validation/error message. Written before implementation —
 * expected to fail (red) until validation-message.tsx exists.
 */
describe("ValidationMessage", () => {
    it("given no validation error (null message), when rendered, then no message is shown", () => {
        render(<ValidationMessage message={null} />);

        expect(screen.queryByTestId("validation-message")).not.toBeInTheDocument();
    });

    it("given a validation error, when rendered, then the corresponding message is displayed inline", () => {
        render(<ValidationMessage message="Paste code before starting an analysis." />);

        expect(screen.getByTestId("validation-message")).toHaveTextContent(
            "Paste code before starting an analysis."
        );
    });

    it("given a validation error, when rendered, then it is announced via an accessible live region", () => {
        render(<ValidationMessage message="Select a language before starting an analysis." />);

        const messageEl = screen.getByTestId("validation-message");
        expect(messageEl).toHaveAttribute("aria-live", "polite");
    });

    it("given a validation error, when rendered, then it uses the destructive color token", () => {
        render(<ValidationMessage message="Paste code before starting an analysis." />);

        expect(screen.getByTestId("validation-message")).toHaveClass("text-destructive");
    });
});
