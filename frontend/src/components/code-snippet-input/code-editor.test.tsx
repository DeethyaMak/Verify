import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CodeEditor } from "@/components/code-snippet-input/code-editor";
import { exampleSnippets, defaultLanguage } from "@/fixtures/exampleSnippets";

/**
 * TDD tests for CodeEditor (FE-02A, subtask 2).
 * Written before implementation — expected to fail (red) until
 * src/components/code-snippet-input/code-editor.tsx exists.
 */
describe("CodeEditor", () => {
    it("given an empty value, when it mounts, then it displays the placeholder/example text", () => {
        render(<CodeEditor value="" onChange={jest.fn()} language={defaultLanguage} />);

        expect(screen.getByTestId("editor-placeholder")).toHaveTextContent(
            exampleSnippets[defaultLanguage]
        );
    });

    it("given a non-empty value, when it mounts, then no placeholder/example text is shown", () => {
        render(
            <CodeEditor value="x = 1" onChange={jest.fn()} language={defaultLanguage} />
        );

        expect(screen.queryByTestId("editor-placeholder")).not.toBeInTheDocument();
    });

    it("given multiline code with indentation, when the value changes, then whitespace and line breaks are preserved", async () => {
        const handleChange = jest.fn();
        render(<CodeEditor value="" onChange={handleChange} />);

        const editor = screen.getByTestId("monaco-editor-mock");
        const multiline = "if True:\n    print(1)\n    print(2)";
        fireEvent.change(editor, { target: { value: multiline } });

        expect(handleChange).toHaveBeenCalledWith(multiline);
    });

    it("given a user pastes a large code snippet, when the paste completes, then the full content is captured without truncation", () => {
        const handleChange = jest.fn();
        render(<CodeEditor value="" onChange={handleChange} />);

        const editor = screen.getByTestId("monaco-editor-mock");
        const largeSnippet = Array.from({ length: 1000 }, (_, i) => `line ${i}`).join(
            "\n"
        );
        fireEvent.change(editor, { target: { value: largeSnippet } });

        expect(handleChange).toHaveBeenCalledWith(largeSnippet);
        expect(handleChange.mock.calls[0][0].split("\n")).toHaveLength(1000);
    });

    it("given an onChange callback prop, when the editor value changes, then the callback is called with the new code string", async () => {
        const user = userEvent.setup();
        const handleChange = jest.fn();
        render(<CodeEditor value="" onChange={handleChange} />);

        const editor = screen.getByTestId("monaco-editor-mock");
        await user.type(editor, "a");

        expect(handleChange).toHaveBeenCalledWith("a");
    });

    it("given a fixed max height, when rendered, then the editor container has an internal scroll instead of expanding", () => {
        render(<CodeEditor value="" onChange={jest.fn()} maxHeight={320} />);

        const container = screen.getByTestId("code-editor-container");
        expect(container).toHaveStyle({ maxHeight: "320px", overflow: "auto" });
    });

    it("given an onCursorChange prop, when the caret moves, then it is called with the current line and column", () => {
        const handleCursorChange = jest.fn();
        render(
            <CodeEditor
                value={"if True:\n    print(1)"}
                onChange={jest.fn()}
                onCursorChange={handleCursorChange}
            />
        );

        const editor = screen.getByTestId("monaco-editor-mock") as HTMLTextAreaElement;
        editor.setSelectionRange(14, 14);
        fireEvent.select(editor);

        expect(handleCursorChange).toHaveBeenCalledWith({ line: 2, column: 6 });
    });
});
