import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CodeEditor } from "@/components/code-snippet-input/code-editor";
import { defaultLanguage } from "@/lib/languages";

/**
 * TDD tests for CodeEditor (FE-02A, subtask 2).
 * Written before implementation — expected to fail (red) until
 * src/components/code-snippet-input/code-editor.tsx exists.
 */
describe("CodeEditor", () => {
    it("given an empty value, when it mounts, then it displays the skill's static placeholder text", () => {
        render(<CodeEditor value="" onChange={jest.fn()} language={defaultLanguage} />);

        expect(screen.getByTestId("editor-placeholder")).toHaveTextContent(
            "Paste a function or module to analyze…"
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

/**
 * TDD tests for CodeEditor interaction states (FE-02D subtask 1: disabled,
 * subtask 2: loading, subtask 5: focused). Written before implementation.
 */
describe("CodeEditor interaction states", () => {
    it("given readOnly is true, when rendered, then the underlying editor is read-only", () => {
        render(<CodeEditor value="const x = 1;" onChange={jest.fn()} readOnly />);

        expect(screen.getByTestId("monaco-editor-mock")).toHaveAttribute("readonly");
    });

    it("given readOnly is false or omitted, when rendered, then the underlying editor is editable", () => {
        render(<CodeEditor value="const x = 1;" onChange={jest.fn()} />);

        expect(screen.getByTestId("monaco-editor-mock")).not.toHaveAttribute("readonly");
    });

    it("given loading is true, when rendered, then a loading indicator is shown instead of the placeholder", () => {
        render(<CodeEditor value="" onChange={jest.fn()} loading />);

        expect(screen.getByTestId("editor-loading-indicator")).toBeInTheDocument();
        expect(screen.queryByTestId("editor-placeholder")).not.toBeInTheDocument();
    });

    it("given loading is false or omitted and the value is empty, when rendered, then no loading indicator is shown", () => {
        render(<CodeEditor value="" onChange={jest.fn()} />);

        expect(screen.queryByTestId("editor-loading-indicator")).not.toBeInTheDocument();
    });

    it("given loading is true, when rendered, then the loading indicator is announced to screen readers via role=status", () => {
        render(<CodeEditor value="" onChange={jest.fn()} loading />);

        expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    });

    it("given an onFocusChange prop, when the Monaco editor gains focus, then it is called with true", () => {
        const handleFocusChange = jest.fn();
        render(<CodeEditor value="" onChange={jest.fn()} onFocusChange={handleFocusChange} />);

        fireEvent.focus(screen.getByTestId("monaco-editor-mock"));

        expect(handleFocusChange).toHaveBeenCalledWith(true);
    });

    it("given an onFocusChange prop, when the Monaco editor loses focus, then it is called with false", () => {
        const handleFocusChange = jest.fn();
        render(<CodeEditor value="" onChange={jest.fn()} onFocusChange={handleFocusChange} />);

        const editor = screen.getByTestId("monaco-editor-mock");
        fireEvent.focus(editor);
        fireEvent.blur(editor);

        expect(handleFocusChange).toHaveBeenLastCalledWith(false);
    });
});
