import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PrimaryGoalField } from "@/components/new-analysis/primary-goal-field";

/** Tests for PrimaryGoalField (FE-04E). */
describe("PrimaryGoalField", () => {
    it("given the field, when rendered, then it has a visible label and placeholder", () => {
        render(<PrimaryGoalField value="" onChange={jest.fn()} />);

        expect(screen.getByLabelText("Primary goal")).toHaveAttribute(
            "placeholder",
            "e.g., Security and release readiness"
        );
    });

    it("given the field, when the user types, then onChange receives the new value", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<PrimaryGoalField value="" onChange={onChange} />);

        await user.type(screen.getByLabelText("Primary goal"), "S");

        expect(onChange).toHaveBeenCalledWith("S");
    });
});
