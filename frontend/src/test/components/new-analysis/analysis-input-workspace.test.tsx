import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AnalysisInputWorkspace } from "@/components/new-analysis/analysis-input-workspace";

/**
 * TDD tests for AnalysisInputWorkspace (FE-04A, subtask 2).
 * Verifies InputMethodTabs composition, the File Upload default, and
 * swapping between the FileUploadPanel placeholder and CodeSnippetInput
 * without the workspace knowing either component's internal
 * implementation (see FE-04A Scope Clarifications).
 * Written before implementation — expected to fail (red) until the
 * workspace is updated in analysis-input-workspace.tsx.
 */
describe("AnalysisInputWorkspace", () => {
    it("given the component, when rendered standalone, then it renders its container without errors", () => {
        render(<AnalysisInputWorkspace />);

        expect(screen.getByTestId("analysis-input-workspace")).toBeInTheDocument();
    });

    it("given the workspace, when rendered, then it shows the InputMethodTabs", () => {
        render(<AnalysisInputWorkspace />);

        expect(screen.getByTestId("input-method-tabs")).toBeInTheDocument();
    });

    it("given the workspace, when first rendered, then File Upload is the active tab and its placeholder is shown", () => {
        render(<AnalysisInputWorkspace />);

        expect(screen.getByTestId("input-method-tab-upload")).toHaveAttribute("aria-selected", "true");
        expect(screen.getByTestId("input-method-tab-snippet")).toHaveAttribute("aria-selected", "false");
        expect(screen.getByTestId("file-upload-panel-placeholder")).toBeInTheDocument();
        expect(screen.queryByTestId("code-editor-container")).not.toBeInTheDocument();
    });

    it("given the user switches to Paste Code, when the tab is clicked, then CodeSnippetInput renders and the placeholder is removed", async () => {
        const user = userEvent.setup();
        render(<AnalysisInputWorkspace />);

        await user.click(screen.getByTestId("input-method-tab-snippet"));

        expect(screen.getByTestId("input-method-tab-snippet")).toHaveAttribute("aria-selected", "true");
        expect(screen.getByTestId("code-editor-container")).toBeInTheDocument();
        expect(screen.queryByTestId("file-upload-panel-placeholder")).not.toBeInTheDocument();
    });

    it("given the user switches back to File Upload, when the tab is clicked, then the placeholder returns and CodeSnippetInput is removed", async () => {
        const user = userEvent.setup();
        render(<AnalysisInputWorkspace />);

        await user.click(screen.getByTestId("input-method-tab-snippet"));
        await user.click(screen.getByTestId("input-method-tab-upload"));

        expect(screen.getByTestId("file-upload-panel-placeholder")).toBeInTheDocument();
        expect(screen.queryByTestId("code-editor-container")).not.toBeInTheDocument();
    });

    it("given the workspace, when rendered, then the container remains flexible without forcing horizontal overflow", () => {
        render(<AnalysisInputWorkspace />);

        expect(screen.getByTestId("analysis-input-workspace")).toHaveClass("min-w-0");
    });
});
