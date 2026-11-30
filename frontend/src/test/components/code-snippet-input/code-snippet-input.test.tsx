import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CodeSnippetInput } from "@/components/code-snippet-input/code-snippet-input";

/**
 * TDD tests for CodeSnippetInput (FE-02A, subtask 4).
 * Composes CodeEditor + EditorStatusBar into the reusable, self-contained
 * top-level input surface. Written before implementation — expected to
 * fail (red) until code-snippet-input.tsx exists.
 */
describe("CodeSnippetInput", () => {
    it("given the component with no parent state, when rendered standalone, then it renders without errors and without a backend connection", () => {
        render(<CodeSnippetInput />);

        expect(screen.getByTestId("code-editor-container")).toBeInTheDocument();
        expect(screen.getByTestId("editor-status-bar")).toBeInTheDocument();
    });

    it("given no value, when rendered, then the status bar shows Ln 1, Col 1 and 0 lines", () => {
        render(<CodeSnippetInput />);

        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent("Ln 1, Col 1");
        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent("0 lines");
    });

    it("given an initial value prop, when rendered, then the editor displays that value", () => {
        render(<CodeSnippetInput value="print('hi')" onChange={jest.fn()} />);

        expect(screen.getByTestId("monaco-editor-mock")).toHaveValue("print('hi')");
        expect(screen.queryByTestId("editor-placeholder")).not.toBeInTheDocument();
    });

    it("given an initial multiline value prop, when rendered, then the status bar line count matches the number of lines", () => {
        render(<CodeSnippetInput value={"line1\nline2\nline3"} onChange={jest.fn()} />);

        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent("3 lines");
    });

    it("given a user edits the code, when the value changes, then the onChange prop is called with the updated code string", async () => {
        const handleChange = jest.fn();
        const user = userEvent.setup();
        render(<CodeSnippetInput value="" onChange={handleChange} />);

        const editor = screen.getByTestId("monaco-editor-mock");
        await user.type(editor, "x");

        expect(handleChange).toHaveBeenCalledWith("x");
    });

    it("given the component is rendered outside the analysis page, when mounted, then it functions independently with no analysis-page dependencies", () => {
        expect(() => render(<CodeSnippetInput />)).not.toThrow();
    });

    it("given the user moves the caret, when the cursor position changes, then the status bar updates to reflect Ln/Col", () => {
        render(<CodeSnippetInput value={"if True:\n    pass"} onChange={jest.fn()} />);

        const editor = screen.getByTestId("monaco-editor-mock") as HTMLTextAreaElement;
        act(() => {
            editor.setSelectionRange(13, 13);
            fireEvent.select(editor);
        });

        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent("Ln 2, Col 5");
    });

    it("given uncontrolled usage with no value/onChange props, when the user types, then the editor updates its own internal value", async () => {
        const user = userEvent.setup();
        render(<CodeSnippetInput />);

        const editor = screen.getByTestId("monaco-editor-mock");
        await user.type(editor, "y");

        expect(editor).toHaveValue("y");
    });

    it("given no value, when rendered, then the status bar falls back to Spaces: 2", () => {
        render(<CodeSnippetInput />);

        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent("Spaces: 2");
    });

    it("given a snippet indented with 4 spaces, when rendered, then the status bar shows Spaces: 4", () => {
        render(
            <CodeSnippetInput
                value={"function greet() {\n    return 'hi';\n}\n"}
                onChange={jest.fn()}
            />
        );

        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent("Spaces: 4");
    });

    it("given a snippet's indentation changes, when the value is updated, then the status bar's Spaces reading updates to match", () => {
        const { rerender } = render(
            <CodeSnippetInput value={"if True:\n  pass\n"} onChange={jest.fn()} />
        );

        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent("Spaces: 2");

        rerender(
            <CodeSnippetInput value={"if True:\n    pass\n"} onChange={jest.fn()} />
        );

        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent("Spaces: 4");
    });
});

/**
 * TDD tests for LanguageSelector integration (FE-02B, subtask 3). Written
 * before implementation — expected to fail (red) until CodeSnippetInput
 * renders a LanguageSelector and wires it to the editor language.
 */
describe("CodeSnippetInput language selection", () => {
    it("given the component renders, when mounted, then a language selector is shown with the default language selected", () => {
        render(<CodeSnippetInput />);

        expect(screen.getByRole("combobox", { name: /language/i })).toHaveValue("typescript");
    });

    it("given a controlled language and onLanguageChange callback, when the user selects a different language, then the parent callback receives that language", async () => {
        const user = userEvent.setup();
        const handleLanguageChange = jest.fn();
        render(<CodeSnippetInput language="python" onLanguageChange={handleLanguageChange} />);

        await user.selectOptions(screen.getByRole("combobox", { name: /language/i }), "javascript");

        expect(handleLanguageChange).toHaveBeenCalledWith("javascript");
    });

    it("given uncontrolled language usage, when the user selects a language, then the selector reflects the new selection", async () => {
        const user = userEvent.setup();
        render(<CodeSnippetInput />);

        await user.selectOptions(screen.getByRole("combobox", { name: /language/i }), "python");

        expect(screen.getByRole("combobox", { name: /language/i })).toHaveValue("python");
    });

    it("given an existing snippet value, when the language is changed, then the snippet code is preserved", async () => {
        const user = userEvent.setup();
        render(<CodeSnippetInput value="print('hi')" onChange={jest.fn()} />);

        await user.selectOptions(screen.getByRole("combobox", { name: /language/i }), "python");

        expect(screen.getByTestId("monaco-editor-mock")).toHaveValue("print('hi')");
    });

    it("given a language is selected, when the editor renders, then the selected language is passed through to the code editor", async () => {
        const user = userEvent.setup();
        render(<CodeSnippetInput />);

        await user.selectOptions(screen.getByRole("combobox", { name: /language/i }), "python");

        expect(screen.getByTestId("monaco-editor-mock")).toHaveAttribute("data-language", "python");
    });
});

describe("CodeSnippetInput file name and formatting controls", () => {
    it("given a snippet with no uploaded source, when rendered, then the header shows a language-derived default file name", () => {
        render(<CodeSnippetInput value="print('hi')" onChange={jest.fn()} />);

        expect(screen.getByText("snippet.ts")).toBeInTheDocument();
    });

    it("given a source name is available, when rendered, then the header uses that file name instead of the default", () => {
        render(
            <CodeSnippetInput
                value="print('hi')"
                onChange={jest.fn()}
                fileName="main.py"
                language="python"
            />
        );

        expect(screen.getByText("main.py")).toBeInTheDocument();
        expect(screen.queryByText("snippet.py")).not.toBeInTheDocument();
    });

    it("given a non-empty snippet, when the format button is clicked, then it formats the code and preserves the selected language", async () => {
        const user = userEvent.setup();
        const handleChange = jest.fn();
        render(<CodeSnippetInput value="function test(){return 1}" onChange={handleChange} />);

        await user.click(screen.getByRole("button", { name: /format code/i }));

        expect(handleChange).toHaveBeenCalledWith("function test() {\n  return 1\n}\n");
        expect(screen.getByRole("combobox", { name: /language/i })).toHaveValue("typescript");
    });

    it("given an empty snippet, when the format button is rendered, then it is disabled", () => {
        render(<CodeSnippetInput value="" onChange={jest.fn()} />);

        expect(screen.getByRole("button", { name: /format code/i })).toBeDisabled();
    });

    it("given format code fails, when the action runs, then the original content remains and an error is shown", async () => {
        const user = userEvent.setup();
        const handleChange = jest.fn();
        render(<CodeSnippetInput value="const x = ;" onChange={handleChange} />);

        await user.click(screen.getByRole("button", { name: /format code/i }));

        expect(handleChange).not.toHaveBeenCalled();
        expect(screen.getByText(/formatting failed/i)).toBeInTheDocument();
    });
});

/**
 * TDD tests for validation integration (FE-02C, subtask 3). Written before
 * implementation — expected to fail (red) until CodeSnippetInput wires
 * validateCodeInput() into an inline ValidationMessage, the file-name
 * status dot, and an onValidationChange callback that a parent-rendered
 * "Analyze Code" action (e.g. FE-04D's StartAnalysisButton) can use to
 * drive its disabled/enabled state.
 */
describe("CodeSnippetInput validation", () => {
    it("given empty code, when rendered, then the inline validation message asks the user to paste code", () => {
        render(<CodeSnippetInput value="" onChange={jest.fn()} />);

        expect(screen.getByTestId("validation-message")).toHaveTextContent(
            "Paste code before starting an analysis."
        );
    });

    it("given empty code, when rendered, then the file name status dot uses the destructive color", () => {
        render(<CodeSnippetInput value="" onChange={jest.fn()} />);

        expect(screen.getByTestId("file-name-status-dot")).toHaveClass("bg-destructive");
    });

    it("given whitespace-only code, when rendered, then the inline validation message is still shown", () => {
        render(<CodeSnippetInput value={"   \n  "} onChange={jest.fn()} />);

        expect(screen.getByTestId("validation-message")).toHaveTextContent(
            "Paste code before starting an analysis."
        );
    });

    it("given non-empty code and a selected language, when rendered, then no validation message is shown", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} />);

        expect(screen.queryByTestId("validation-message")).not.toBeInTheDocument();
    });

    it("given non-empty code and a selected language, when rendered, then the file name status dot uses the pending (brand) color", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} />);

        expect(screen.getByTestId("file-name-status-dot")).toHaveClass("bg-brand");
    });

    it("given the user types code into an empty editor, when the value becomes non-empty, then the validation message updates in real time", async () => {
        const user = userEvent.setup();
        render(<CodeSnippetInput />);

        expect(screen.getByTestId("validation-message")).toBeInTheDocument();

        const editor = screen.getByTestId("monaco-editor-mock");
        await user.type(editor, "x");

        expect(screen.queryByTestId("validation-message")).not.toBeInTheDocument();
    });

    it("given an onValidationChange callback, when rendered with empty code, then it is called with an invalid, empty-code result", () => {
        const handleValidationChange = jest.fn();
        render(<CodeSnippetInput value="" onChange={jest.fn()} onValidationChange={handleValidationChange} />);

        expect(handleValidationChange).toHaveBeenCalledWith(
            expect.objectContaining({ isValid: false, error: "empty" })
        );
    });

    it("given an onValidationChange callback, when rendered with valid code, then it is called with a valid result", () => {
        const handleValidationChange = jest.fn();
        render(
            <CodeSnippetInput
                value="const x = 1;"
                onChange={jest.fn()}
                onValidationChange={handleValidationChange}
            />
        );

        expect(handleValidationChange).toHaveBeenCalledWith(
            expect.objectContaining({ isValid: true, error: null })
        );
    });

    it("given the snippet has already been analyzed, when rendered with empty code, then the status dot is hidden regardless of the error state", () => {
        render(<CodeSnippetInput value="" onChange={jest.fn()} isAnalyzed />);

        expect(screen.queryByTestId("file-name-status-dot")).not.toBeInTheDocument();
    });
});

/**
 * TDD tests for interaction states (FE-02D). Written before implementation —
 * expected to fail (red) until CodeSnippetInput supports `disabled`,
 * `loading`, `error`, and Monaco-driven `focused` state, with a
 * `data-state` attribute reflecting the resolved priority order:
 * Disabled > Loading > Error > Focused > Populated > Default.
 */
describe("CodeSnippetInput disabled state", () => {
    it("given no disabled prop, when rendered with valid code, then the container's data-state is not disabled", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} />);

        expect(screen.getByTestId("code-snippet-input")).not.toHaveAttribute("data-state", "disabled");
    });

    it("given disabled is true, when rendered, then the container's data-state is disabled", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} disabled />);

        expect(screen.getByTestId("code-snippet-input")).toHaveAttribute("data-state", "disabled");
    });

    it("given disabled is true, when rendered, then the language selector is disabled", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} disabled />);

        expect(screen.getByRole("combobox", { name: /language/i })).toBeDisabled();
    });

    it("given disabled is true, when rendered, then the format code button is disabled", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} disabled />);

        expect(screen.getByRole("button", { name: /format code/i })).toBeDisabled();
    });

    it("given disabled is true, when rendered, then the underlying editor is read-only", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} disabled />);

        expect(screen.getByTestId("monaco-editor-mock")).toHaveAttribute("readonly");
    });

    it("given disabled is true, when the editor's onChange fires directly (bypassing readOnly), then onChange is not invoked and the value is unchanged", () => {
        const handleChange = jest.fn();
        render(<CodeSnippetInput value="const x = 1;" onChange={handleChange} disabled />);

        fireEvent.change(screen.getByTestId("monaco-editor-mock"), { target: { value: "const x = 2;" } });

        expect(handleChange).not.toHaveBeenCalled();
    });
});

describe("CodeSnippetInput loading state", () => {
    it("given loading is true, when rendered, then the container's data-state is loading", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} loading />);

        expect(screen.getByTestId("code-snippet-input")).toHaveAttribute("data-state", "loading");
    });

    it("given loading is true, when rendered, then the language selector and format button are disabled", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} loading />);

        expect(screen.getByRole("combobox", { name: /language/i })).toBeDisabled();
        expect(screen.getByRole("button", { name: /format code/i })).toBeDisabled();
    });

    it("given loading is true, when rendered, then the underlying editor is read-only and shows a loading indicator", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} loading />);

        expect(screen.getByTestId("monaco-editor-mock")).toHaveAttribute("readonly");
        expect(screen.getByTestId("editor-loading-indicator")).toBeInTheDocument();
    });

    it("given both disabled and loading are true, when rendered, then the container's data-state is disabled, not loading", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} disabled loading />);

        expect(screen.getByTestId("code-snippet-input")).toHaveAttribute("data-state", "disabled");
    });

    it("given loading is true, when the editor's onChange fires directly (bypassing readOnly), then onChange is not invoked and the value is unchanged", () => {
        const handleChange = jest.fn();
        render(<CodeSnippetInput value="const x = 1;" onChange={handleChange} loading />);

        fireEvent.change(screen.getByTestId("monaco-editor-mock"), { target: { value: "const x = 2;" } });

        expect(handleChange).not.toHaveBeenCalled();
    });
});

describe("CodeSnippetInput error state", () => {
    it("given an external error prop, when rendered with otherwise-valid code, then the container's data-state is error", () => {
        render(
            <CodeSnippetInput value="const x = 1;" onChange={jest.fn()} error="Failed to load snippet." />
        );

        expect(screen.getByTestId("code-snippet-input")).toHaveAttribute("data-state", "error");
    });

    it("given an external error prop, when rendered, then the external message is shown in the validation message", () => {
        render(
            <CodeSnippetInput value="const x = 1;" onChange={jest.fn()} error="Failed to load snippet." />
        );

        expect(screen.getByTestId("validation-message")).toHaveTextContent("Failed to load snippet.");
    });

    it("given an external error prop, when the format button renders, then the original code value is left untouched", () => {
        const handleChange = jest.fn();
        render(
            <CodeSnippetInput
                value="const x = 1;"
                onChange={handleChange}
                error="Failed to load snippet."
            />
        );

        expect(handleChange).not.toHaveBeenCalled();
        expect(screen.getByTestId("monaco-editor-mock")).toHaveValue("const x = 1;");
    });

    it("given no external error and valid non-empty code, when rendered, then no validation message is shown", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} error={null} />);

        expect(screen.queryByTestId("validation-message")).not.toBeInTheDocument();
    });

    it("given both an internal validation failure and an external error, when rendered, then the external error message takes precedence", () => {
        render(<CodeSnippetInput value="" onChange={jest.fn()} error="Failed to load snippet." />);

        expect(screen.getByTestId("validation-message")).toHaveTextContent("Failed to load snippet.");
    });
});

describe("CodeSnippetInput populated state", () => {
    it("given valid non-empty code, when rendered, then the container's data-state is populated", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} />);

        expect(screen.getByTestId("code-snippet-input")).toHaveAttribute("data-state", "populated");
    });

    it("given no code, when rendered, then the container's data-state is not populated (the empty-code validation error takes precedence)", () => {
        render(<CodeSnippetInput value="" onChange={jest.fn()} />);

        expect(screen.getByTestId("code-snippet-input")).not.toHaveAttribute("data-state", "populated");
    });

    it("given whitespace-only code, when rendered, then the container's data-state is not populated (the empty-code validation error takes precedence)", () => {
        render(<CodeSnippetInput value={"   \n  "} onChange={jest.fn()} />);

        expect(screen.getByTestId("code-snippet-input")).not.toHaveAttribute("data-state", "populated");
    });

    it("given whitespace-only code and a suppressed internal error (external error explicitly cleared has no effect on emptiness), when rendered, then it is still not treated as populated", () => {
        render(<CodeSnippetInput value={"   \n  "} onChange={jest.fn()} error={null} />);

        expect(screen.getByTestId("code-snippet-input")).not.toHaveAttribute("data-state", "populated");
    });
});

describe("CodeSnippetInput focused state", () => {
    it("given valid code, when the Monaco editor gains focus, then the container's data-state is focused", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} />);

        fireEvent.focus(screen.getByTestId("monaco-editor-mock"));

        expect(screen.getByTestId("code-snippet-input")).toHaveAttribute("data-state", "focused");
    });

    it("given the Monaco editor is focused, when it loses focus, then the container's data-state reverts to populated", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} />);

        const editor = screen.getByTestId("monaco-editor-mock");
        fireEvent.focus(editor);
        fireEvent.blur(editor);

        expect(screen.getByTestId("code-snippet-input")).toHaveAttribute("data-state", "populated");
    });

    it("given the Monaco editor is focused, when the language selector is interacted with, then the focused state is not triggered by that interaction alone", async () => {
        const user = userEvent.setup();
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} />);

        await user.selectOptions(screen.getByRole("combobox", { name: /language/i }), "python");

        expect(screen.getByTestId("code-snippet-input")).not.toHaveAttribute("data-state", "focused");
    });

    it("given the Monaco editor is focused, when the input also has an error, then error takes priority over focused", () => {
        render(<CodeSnippetInput value="" onChange={jest.fn()} />);

        fireEvent.focus(screen.getByTestId("monaco-editor-mock"));

        expect(screen.getByTestId("code-snippet-input")).toHaveAttribute("data-state", "error");
    });
});

describe("CodeSnippetInput state priority and integration", () => {
    it("given disabled is true and the code is empty (which would otherwise be an error), when rendered, then the container's data-state is disabled, not error", () => {
        render(<CodeSnippetInput value="" onChange={jest.fn()} disabled />);

        expect(screen.getByTestId("code-snippet-input")).toHaveAttribute("data-state", "disabled");
    });

    it("given loading is true and an external error is present, when rendered, then the container's data-state is loading, not error", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} loading error="Failed to load snippet." />);

        expect(screen.getByTestId("code-snippet-input")).toHaveAttribute("data-state", "loading");
    });

    it("given valid populated code with no error, when the editor is focused, then focused still takes priority over populated", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} />);

        fireEvent.focus(screen.getByTestId("monaco-editor-mock"));

        expect(screen.getByTestId("code-snippet-input")).toHaveAttribute("data-state", "focused");
    });

    it("given the component is disabled, when tabbing through controls, then the language selector and format button are removed from the tab order", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} disabled />);

        expect(screen.getByRole("combobox", { name: /language/i })).toHaveAttribute("disabled");
        expect(screen.getByRole("button", { name: /format code/i })).toHaveAttribute("disabled");
    });

    it("given the component is in its default interactive state, when tabbing, then the language selector and format button remain keyboard-reachable", () => {
        render(<CodeSnippetInput value="const x = 1;" onChange={jest.fn()} />);

        expect(screen.getByRole("combobox", { name: /language/i })).not.toBeDisabled();
        expect(screen.getByRole("button", { name: /format code/i })).not.toBeDisabled();
    });
});
