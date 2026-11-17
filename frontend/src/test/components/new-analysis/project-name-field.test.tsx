import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectNameField } from "@/components/new-analysis/project-name-field";

/** Tests for ProjectNameField (FE-04E). */
describe("ProjectNameField", () => {
    it("given the field, when rendered, then it has a visible label, placeholder, and helper text", () => {
        render(<ProjectNameField value="" onChange={jest.fn()} />);

        const input = screen.getByLabelText("Project name");
        expect(input).toHaveAttribute("placeholder", "e.g., Authentication Service");
        expect(screen.getByText("Used to organize this analysis.")).toBeInTheDocument();
    });

    it("given the field, when the user types, then onChange receives the new value", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<ProjectNameField value="" onChange={onChange} />);

        await user.type(screen.getByLabelText("Project name"), "A");

        expect(onChange).toHaveBeenCalledWith("A");
    });
});
