import { render, screen, within } from "@testing-library/react";
import { VerificationStatusPanel } from "@/components/new-analysis/verification-status-panel";

const count = (status: string) => within(screen.getByTestId(`verification-count-${status}`));

describe("VerificationStatusPanel", () => {
    it("shows the counts it is given under each status", () => {
        render(<VerificationStatusPanel counts={{ verified: 3, review: 5, unverified: 0 }} />);

        expect(screen.getByRole("heading", { name: "Verification status" })).toBeInTheDocument();
        expect(count("verified").getByText("3")).toBeInTheDocument();
        expect(count("review").getByText("5")).toBeInTheDocument();
        expect(count("unverified").getByText("0")).toBeInTheDocument();
        expect(count("verified").getByText("Verified")).toBeInTheDocument();
    });

    it("says what the statuses mean, without claiming the model's reasoning was checked", () => {
        render(<VerificationStatusPanel counts={{ verified: 1, review: 1, unverified: 1 }} />);

        expect(screen.getByText(/reasoning isn't checked/)).toBeInTheDocument();
        expect(screen.queryByText(/confidence|preview/i)).not.toBeInTheDocument();
    });

    it("says so, and shows no numbers, when the result has no counts", () => {
        render(<VerificationStatusPanel />);

        expect(screen.getByText(/isn't available/)).toBeInTheDocument();
        expect(screen.queryByTestId("verification-count-verified")).not.toBeInTheDocument();
    });
});
