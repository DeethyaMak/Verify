import { render, screen } from "@testing-library/react";
import { AnalysisPageHeader } from "@/components/new-analysis/analysis-page-header";

/**
 * TDD tests for AnalysisPageHeader (FE-04A, subtask 1).
 * Written before implementation — expected to fail (red) until
 * analysis-page-header.tsx exists.
 */
describe("AnalysisPageHeader", () => {
    it("given no inputMethod prop, when rendered, then it defaults to the File upload title and subtitle", () => {
        render(<AnalysisPageHeader />);

        expect(screen.getByTestId("analysis-page-header")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: /start a new analysis/i })).toBeInTheDocument();
        expect(screen.getByTestId("analysis-page-header")).toHaveTextContent(/upload source files or paste a focused snippet/i);
    });

    it("given inputMethod is \"upload\", when rendered, then it shows the File Upload title and subtitle (docs/issues/File Upload.png)", () => {
        render(<AnalysisPageHeader inputMethod="upload" />);

        expect(screen.getByRole("heading", { name: /start a new analysis/i })).toBeInTheDocument();
        expect(screen.getByTestId("analysis-page-header")).toHaveTextContent(/upload source files or paste a focused snippet/i);
    });

    it("given inputMethod is \"snippet\", when rendered, then it shows the Code Snippet title and subtitle (docs/issues/Code Snippet.png)", () => {
        render(<AnalysisPageHeader inputMethod="snippet" />);

        expect(screen.getByRole("heading", { name: /analyze a code snippet/i })).toBeInTheDocument();
        expect(screen.getByTestId("analysis-page-header")).toHaveTextContent(/paste a focused function or module/i);
    });

    it("given the header, when rendered, then it includes the PrivacyBadge (FE-04C)", () => {
        render(<AnalysisPageHeader />);

        const header = screen.getByTestId("analysis-page-header");
        expect(header).toContainElement(screen.getByTestId("privacy-badge"));
        expect(header).toHaveTextContent(/private by default/i);
    });

    /**
     * FE-04H: on narrow screens the title/subtitle stack above the privacy
     * badge instead of forcing them onto one cramped row; at sm and above
     * they sit side by side as in the desktop reference.
     */
    it("given the header, when rendered, then it stacks vertically by default and switches to a row at the sm breakpoint", () => {
        render(<AnalysisPageHeader />);

        const header = screen.getByTestId("analysis-page-header");
        expect(header).toHaveClass("flex-col");
        expect(header).toHaveClass("sm:flex-row");
    });
});
