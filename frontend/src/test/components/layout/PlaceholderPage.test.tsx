import { render, screen } from "@testing-library/react";

import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

/**
 * TDD tests for PlaceholderPage (FE-NAV-01, subtask 4).
 * Written before implementation — expected to fail (red) until
 * PlaceholderPage.tsx exists.
 */
describe("PlaceholderPage", () => {
    it("given a title, when rendered, then it shows the title and does not throw", () => {
        expect(() => render(<PlaceholderPage title="Projects" />)).not.toThrow();

        expect(screen.getByRole("heading", { name: "Projects" })).toBeInTheDocument();
    });
});
