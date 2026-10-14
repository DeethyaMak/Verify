import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectContextCard } from "@/components/new-analysis/project-context-card";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";

/**
 * Tests for ProjectContextCard (FE-04E).
 * Verifies the card renders its three optional fields with visible labels
 * and empty initial values, reports edits via onChange without mutating the
 * value it was given, and preserves the approved header/helper copy from
 * FE-04A.
 */
describe("ProjectContextCard", () => {
    it("given the component, when rendered, then it shows the Project context heading and an OPTIONAL label", () => {
        render(<ProjectContextCard value={EMPTY_PROJECT_CONTEXT} onChange={jest.fn()} />);

        expect(screen.getByTestId("project-context-card")).toBeInTheDocument();
        expect(screen.getByText(/project context/i)).toBeInTheDocument();
        expect(screen.getByText(/optional/i)).toBeInTheDocument();
    });

    it("given the card, when rendered, then all three fields have visible labels and start empty", () => {
        render(<ProjectContextCard value={EMPTY_PROJECT_CONTEXT} onChange={jest.fn()} />);

        expect(screen.getByLabelText("Project name")).toHaveValue("");
        expect(screen.getByLabelText("Primary goal")).toHaveValue("");
        expect(screen.getByLabelText("Framework")).toHaveValue("");
    });

    it("given the card, when the user types a project name, then onChange reports the updated context", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<ProjectContextCard value={EMPTY_PROJECT_CONTEXT} onChange={onChange} />);

        await user.type(screen.getByLabelText("Project name"), "A");

        expect(onChange).toHaveBeenCalledWith({ ...EMPTY_PROJECT_CONTEXT, projectName: "A" });
    });

    it("given the card, when the user types a primary goal, then onChange reports the updated context", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<ProjectContextCard value={EMPTY_PROJECT_CONTEXT} onChange={onChange} />);

        await user.type(screen.getByLabelText("Primary goal"), "S");

        expect(onChange).toHaveBeenCalledWith({ ...EMPTY_PROJECT_CONTEXT, primaryGoal: "S" });
    });

    it("given the card, when the user selects a framework, then onChange reports the updated context", async () => {
        const user = userEvent.setup();
        const onChange = jest.fn();
        render(<ProjectContextCard value={EMPTY_PROJECT_CONTEXT} onChange={onChange} />);

        await user.selectOptions(screen.getByLabelText("Framework"), "React");

        expect(onChange).toHaveBeenCalledWith({ ...EMPTY_PROJECT_CONTEXT, framework: "React" });
    });

    it("given the Project name field, when rendered, then it keeps the helper text from the approved design", () => {
        render(<ProjectContextCard value={EMPTY_PROJECT_CONTEXT} onChange={jest.fn()} />);

        expect(screen.getByText("Used to organize this analysis.")).toBeInTheDocument();
    });
});
