import { render, screen } from "@testing-library/react";
import { NewAnalysisPage } from "@/components/new-analysis/new-analysis-page";

/**
 * TDD tests for NewAnalysisPage (FE-04A, subtask 1).
 * Verifies the page-level composition: AnalysisPageHeader above
 * NewAnalysisLayout, with AnalysisInputWorkspace and AnalysisSidebar in
 * their respective columns. The page must render standalone, with no
 * dependency on AppShell or a router (see FE-04A Scope Clarifications).
 * Written before implementation — expected to fail (red) until
 * new-analysis-page.tsx exists.
 */
describe("NewAnalysisPage", () => {
    it("given no surrounding app shell or router, when rendered standalone, then it renders without errors", () => {
        expect(() => render(<NewAnalysisPage />)).not.toThrow();
    });

    it("given the page, when rendered, then the header appears above the two-column layout", () => {
        render(<NewAnalysisPage />);

        const header = screen.getByTestId("analysis-page-header");
        const layout = screen.getByTestId("new-analysis-layout");
        expect(header.compareDocumentPosition(layout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("given the page, when rendered, then the input workspace renders in the layout's workspace column", () => {
        render(<NewAnalysisPage />);

        const workspaceColumn = screen.getByTestId("analysis-layout-workspace-column");
        expect(workspaceColumn).toContainElement(screen.getByTestId("analysis-input-workspace"));
    });

    it("given the page, when rendered, then the sidebar renders in the layout's sidebar column", () => {
        render(<NewAnalysisPage />);

        const sidebarColumn = screen.getByTestId("analysis-layout-sidebar-column");
        expect(sidebarColumn).toContainElement(screen.getByTestId("analysis-sidebar"));
    });
});
