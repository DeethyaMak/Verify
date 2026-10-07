import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

    it("given the page, when rendered, then FlowContext appears above AnalysisPageHeader with Input as the current step (FE-04C)", () => {
        render(<NewAnalysisPage />);

        const flowContext = screen.getByTestId("flow-context");
        const header = screen.getByTestId("analysis-page-header");
        expect(flowContext.compareDocumentPosition(header) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(screen.getByTestId("workflow-step-input")).toHaveAttribute("aria-current", "step");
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

    it("given the user switches the active input method, when the tab changes, then the sidebar cards remain rendered unchanged", async () => {
        const user = userEvent.setup();
        render(<NewAnalysisPage />);

        expect(screen.getByTestId("project-context-card")).toBeInTheDocument();
        expect(screen.getByTestId("analysis-ready-card")).toBeInTheDocument();

        await user.click(screen.getByTestId("input-method-tab-snippet"));

        expect(screen.getByTestId("project-context-card")).toBeInTheDocument();
        expect(screen.getByTestId("analysis-ready-card")).toBeInTheDocument();
    });

    it("given the user switches to Paste code, when the tab changes, then the header title/subtitle match the Code Snippet reference (docs/issues/Code Snippet.png)", async () => {
        const user = userEvent.setup();
        render(<NewAnalysisPage />);

        expect(screen.getByRole("heading", { name: /start a new analysis/i })).toBeInTheDocument();

        await user.click(screen.getByTestId("input-method-tab-snippet"));

        expect(screen.getByRole("heading", { name: /analyze a code snippet/i })).toBeInTheDocument();
        expect(screen.getByTestId("analysis-page-header")).toHaveTextContent(/paste a focused function or module/i);
    });

    it("given the user switches back to File upload, when the tab changes, then the header title/subtitle match the File Upload reference (docs/issues/File Upload.png)", async () => {
        const user = userEvent.setup();
        render(<NewAnalysisPage />);

        await user.click(screen.getByTestId("input-method-tab-snippet"));
        await user.click(screen.getByTestId("input-method-tab-upload"));

        expect(screen.getByRole("heading", { name: /start a new analysis/i })).toBeInTheDocument();
        expect(screen.getByTestId("analysis-page-header")).toHaveTextContent(/upload source files or paste a focused snippet/i);
    });
});
