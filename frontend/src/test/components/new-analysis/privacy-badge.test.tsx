import { render, screen } from "@testing-library/react";
import { PrivacyBadge } from "@/components/new-analysis/privacy-badge";

/**
 * TDD tests for PrivacyBadge (FE-04C, subtask 3).
 * Written before implementation — expected to fail (red) until
 * privacy-badge.tsx exists.
 */
describe("PrivacyBadge", () => {
    it("given the badge, when rendered, then it shows the Private by default copy", () => {
        render(<PrivacyBadge />);

        expect(screen.getByTestId("privacy-badge")).toHaveTextContent(/private by default/i);
    });
});
