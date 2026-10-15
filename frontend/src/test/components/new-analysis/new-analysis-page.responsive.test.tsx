import { render, screen } from "@testing-library/react";
import { NewAnalysisPage } from "@/components/new-analysis/new-analysis-page";

/**
 * TDD tests for NewAnalysisPage responsive behavior (FE-04H, subtask 2).
 * These are class-contract checks (jsdom doesn't evaluate real media
 * queries): they verify the page root carries the Tailwind utility classes
 * that guard against page-level horizontal overflow and reduce outer
 * padding on narrow screens before restoring it at larger widths.
 */
describe("NewAnalysisPage responsive layout (FE-04H)", () => {
    it("given the page, when rendered, then the root container guards against page-level horizontal overflow", () => {
        render(<NewAnalysisPage />);

        expect(screen.getByTestId("new-analysis-page")).toHaveClass("overflow-x-hidden");
    });

    it("given the page, when rendered, then outer padding is reduced by default and restored at the sm breakpoint", () => {
        render(<NewAnalysisPage />);

        const page = screen.getByTestId("new-analysis-page");
        expect(page).toHaveClass("px-4");
        expect(page).toHaveClass("py-6");
        expect(page).toHaveClass("sm:px-6");
        expect(page).toHaveClass("sm:py-8");
    });
});
