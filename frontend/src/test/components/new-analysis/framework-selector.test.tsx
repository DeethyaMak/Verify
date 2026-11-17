import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FrameworkSelector } from "@/components/new-analysis/framework-selector";
import { FRAMEWORK_OPTIONS } from "@/lib/frameworks";

/** Tests for FrameworkSelector (FE-04E). */
describe("FrameworkSelector", () => {
    it("given the component, when rendered, then it shows the placeholder option plus every framework option", () => {
        render(<FrameworkSelector value="" onChange={jest.fn()} />);

        expect(screen.getByRole("option", { name: "Select a framework" })).toBeInTheDocument();
        for (const framework of FRAMEWORK_OPTIONS) {
            expect(screen.getByRole("option", { name: framework })).toBeInTheDocument();
        }
    });

    it("given no value, when rendered, then the placeholder option is selected", () => {
        render(<FrameworkSelector value="" onChange={jest.fn()} />);

        expect(screen.getByLabelText("Framework")).toHaveValue("");
    });

    it("given a value is selected, when the user changes the selection, then the parent callback receives that framework", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<FrameworkSelector value="" onChange={onChange} />);

        await user.selectOptions(screen.getByLabelText("Framework"), "React");

        expect(onChange).toHaveBeenCalledWith("React");
    });
});
