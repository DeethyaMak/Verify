import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NewAnalysisPage } from "@/components/new-analysis/new-analysis-page";

/**
 * Tests that project context (FE-04E) is owned at the page level and never
 * disturbs either input workspace: editing project name, primary goal, or
 * framework must not remount or reset CodeSnippetInput/FileUploadPanel.
 */
describe("NewAnalysisPage project context", () => {
    it("given the user has typed a snippet, when they edit the project name, then the snippet editor keeps its content and DOM node", async () => {
        const user = userEvent.setup();
        render(<NewAnalysisPage />);

        await user.click(screen.getByRole("tab", { name: /paste code/i }));
        const editor = screen.getByTestId("monaco-editor-mock");
        await user.type(editor, "let a = 1;");

        await user.type(screen.getByLabelText("Project name"), "Auth Service");

        expect(screen.getByTestId("monaco-editor-mock")).toBe(editor);
        expect(editor).toHaveValue("let a = 1;");
    });

    it("given the user has typed a snippet, when they edit the primary goal, then the snippet editor keeps its content and DOM node", async () => {
        const user = userEvent.setup();
        render(<NewAnalysisPage />);

        await user.click(screen.getByRole("tab", { name: /paste code/i }));
        const editor = screen.getByTestId("monaco-editor-mock");
        await user.type(editor, "let a = 1;");

        await user.type(screen.getByLabelText("Primary goal"), "Security");

        expect(screen.getByTestId("monaco-editor-mock")).toBe(editor);
        expect(editor).toHaveValue("let a = 1;");
    });

    it("given the user has typed a snippet, when they change the framework, then the snippet editor keeps its content and DOM node", async () => {
        const user = userEvent.setup();
        render(<NewAnalysisPage />);

        await user.click(screen.getByRole("tab", { name: /paste code/i }));
        const editor = screen.getByTestId("monaco-editor-mock");
        await user.type(editor, "let a = 1;");

        await user.selectOptions(screen.getByLabelText("Framework"), "React");

        expect(screen.getByTestId("monaco-editor-mock")).toBe(editor);
        expect(editor).toHaveValue("let a = 1;");
    });

    it("given the user edits project context, when the input method is switched and switched back, then the project context values are preserved", async () => {
        const user = userEvent.setup();
        render(<NewAnalysisPage />);

        await user.type(screen.getByLabelText("Project name"), "Auth Service");
        await user.click(screen.getByTestId("input-method-tab-snippet"));
        await user.click(screen.getByTestId("input-method-tab-upload"));

        expect(screen.getByLabelText("Project name")).toHaveValue("Auth Service");
    });
});
