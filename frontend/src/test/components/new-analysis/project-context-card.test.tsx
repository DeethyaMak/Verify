import { render, screen } from "@testing-library/react";
import { ProjectContextCard } from "@/components/new-analysis/project-context-card";

/**
 * TDD tests for ProjectContextCard (FE-04A, subtask 3).
 * Built as a layout placeholder matching the approved structure (heading,
 * optional badge, placeholder body) — no real fields or validation yet
 * (see FE-04A Scope Clarifications).
 * Written before implementation — expected to fail (red) until
 * project-context-card.tsx exists.
 */
describe("ProjectContextCard", () => {
    it("given the component, when rendered, then it shows the Project context heading and an OPTIONAL label", () => {
        render(<ProjectContextCard />);

        expect(screen.getByTestId("project-context-card")).toBeInTheDocument();
        expect(screen.getByText(/project context/i)).toBeInTheDocument();
        expect(screen.getByText(/optional/i)).toBeInTheDocument();
    });
});
