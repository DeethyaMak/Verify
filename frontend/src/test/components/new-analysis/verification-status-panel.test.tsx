import { render, screen } from "@testing-library/react";
import { VerificationStatusPanel } from "@/components/new-analysis/verification-status-panel";

/**
 * TDD tests for FE-05D Subtask 5: a static, clearly non-functional
 * placeholder panel matching docs/issues/Verify — Results Dashboard.png.
 * It must not claim to represent real verification data.
 */
describe("VerificationStatusPanel", () => {
    it("shows the heading and the three static status counts", () => {
        render(<VerificationStatusPanel />);

        expect(screen.getByRole("heading", { name: "Verification status" })).toBeInTheDocument();
        expect(screen.getByText("Verified")).toBeInTheDocument();
        expect(screen.getByText("Review")).toBeInTheDocument();
        expect(screen.getByText("Unverified")).toBeInTheDocument();
    });

    it("clearly labels the data as a non-functional preview", () => {
        render(<VerificationStatusPanel />);

        expect(screen.getByText(/preview|sample|not.*connected/i)).toBeInTheDocument();
    });
});
