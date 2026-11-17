import { fireEvent, render, screen } from "@testing-library/react";
import { CancelAnalysisButton } from "@/components/new-analysis/cancel-analysis-button";

/**
 * TDD tests for FE-05C subtask 4 (CancelAnalysisButton). Written before
 * implementation — expected to fail (red) until cancel-analysis-button.tsx
 * exists. `isCancelling` is a parent-controlled prop (FE-05C Clarification 3)
 * — the component does not manage its own async cancelling state.
 */
describe("CancelAnalysisButton", () => {
    it("given isCancelling is false, when rendered, then the button is enabled with the accessible name 'Cancel analysis'", () => {
        render(<CancelAnalysisButton onCancel={() => { }} />);

        const button = screen.getByRole("button", { name: "Cancel analysis" });
        expect(button).toBeEnabled();
    });

    it("given the button is clicked, when enabled, then onCancel fires", () => {
        const onCancel = jest.fn();
        render(<CancelAnalysisButton onCancel={onCancel} />);

        fireEvent.click(screen.getByRole("button", { name: "Cancel analysis" }));

        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("given isCancelling is true, when rendered, then the button is disabled and labeled 'Cancelling…'", () => {
        render(<CancelAnalysisButton onCancel={() => { }} isCancelling />);

        const button = screen.getByRole("button", { name: "Cancelling…" });
        expect(button).toBeDisabled();
    });

    it("given isCancelling is true, when clicked, then onCancel does not fire", () => {
        const onCancel = jest.fn();
        render(<CancelAnalysisButton onCancel={onCancel} isCancelling />);

        fireEvent.click(screen.getByRole("button", { name: "Cancelling…" }));

        expect(onCancel).not.toHaveBeenCalled();
    });

    it("given the button, when rendered, then it conveys destructive intent via styling", () => {
        render(<CancelAnalysisButton onCancel={() => { }} />);

        const button = screen.getByRole("button", { name: "Cancel analysis" });
        expect(button.className).toMatch(/destructive/);
    });

    it("given the component, when rendered, then it shows the explanatory note", () => {
        render(<CancelAnalysisButton onCancel={() => { }} />);

        expect(screen.getByText("You can safely leave this page.")).toBeInTheDocument();
    });
});
