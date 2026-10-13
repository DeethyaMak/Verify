import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Editor from "@monaco-editor/react";
import { LANGUAGE_OPTIONS, defaultLanguage } from "@/lib/languages";

/**
 * Sanity check for the FE-02A test harness (Jest + RTL + jsdom + Monaco mock).
 * Not a component test for CodeSnippetInput itself — that TDD suite starts
 * in the next subtask.
 */
describe("test harness setup", () => {
    it("given the Monaco mock, when rendered, then it behaves like a text input", async () => {
        const user = userEvent.setup();
        const handleChange = jest.fn();

        render(<Editor value="" onChange={handleChange} />);

        const editor = screen.getByTestId("monaco-editor-mock");
        await user.type(editor, "hi");

        expect(handleChange).toHaveBeenCalled();
    });

    it("given the supported language list, when loaded, then it matches the skill's authoritative LANGUAGE_OPTIONS and default", () => {
        expect(LANGUAGE_OPTIONS.map((option) => option.value)).toEqual([
            "typescript",
            "javascript",
            "python",
            // "java", // Disabled until the backend has a Java parser.
        ]);
        expect(defaultLanguage).toBe("typescript");
    });
});
