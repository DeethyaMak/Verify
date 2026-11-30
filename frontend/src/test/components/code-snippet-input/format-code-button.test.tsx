import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormatCodeButton } from "@/components/code-snippet-input/format-code-button";

/**
 * Dedicated unit tests for FormatCodeButton (FE-02E subtask 2), required by
 * the ticket's acceptance criteria and flagged as missing during PR review.
 */
describe("FormatCodeButton", () => {
    it("given the button renders, when queried by accessible name, then it exposes a 'Format code' label with no visible text", () => {
        render(<FormatCodeButton />);

        const button = screen.getByRole("button", { name: /format code/i });
        expect(button).toBeInTheDocument();
        expect(button).toHaveAttribute("title", "Format code");
        expect(button.textContent).toBe("");
    });

    it("given an onClick handler, when the button is clicked, then the handler is called", async () => {
        const user = userEvent.setup();
        const handleClick = jest.fn();
        render(<FormatCodeButton onClick={handleClick} />);

        await user.click(screen.getByRole("button", { name: /format code/i }));

        expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it("given disabled is true, when rendered, then the button is disabled and does not fire onClick", async () => {
        const user = userEvent.setup();
        const handleClick = jest.fn();
        render(<FormatCodeButton onClick={handleClick} disabled />);

        const button = screen.getByRole("button", { name: /format code/i });
        expect(button).toBeDisabled();

        await user.click(button);
        expect(handleClick).not.toHaveBeenCalled();
    });

    it("given isLoading is true, when rendered, then the button is disabled and marked busy", () => {
        render(<FormatCodeButton isLoading />);

        const button = screen.getByRole("button", { name: /format code/i });
        expect(button).toBeDisabled();
        expect(button).toHaveAttribute("aria-busy", "true");
    });
});
