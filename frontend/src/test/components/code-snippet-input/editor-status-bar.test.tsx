import { render, screen } from "@testing-library/react";
import { EditorStatusBar } from "@/components/code-snippet-input/editor-status-bar";

/**
 * TDD tests for EditorStatusBar (FE-02A, subtask 3).
 * Matches the status bar in docs/issues/Code Snippet.png and the
 * EditorStatusBar spec in .github/skills/SKILL.md — no raw character
 * count, just cursor position, spaces, encoding, and line count.
 */
describe("EditorStatusBar", () => {
    it("given a cursor position and line count, when rendered, then it displays 'Ln {line}, Col {column}' and '{n} lines'", () => {
        render(
            <EditorStatusBar cursor={{ line: 7, column: 18 }} lineCount={16} />
        );

        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent(
            "Ln 7, Col 18"
        );
        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent(
            "16 lines"
        );
    });

    it("given default spaces and encoding, when rendered, then it displays 'Spaces: 2' and 'UTF-8'", () => {
        render(<EditorStatusBar cursor={{ line: 1, column: 1 }} lineCount={1} />);

        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent(
            "Spaces: 2"
        );
        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent(
            "UTF-8"
        );
    });

    it("given an empty editor, when rendered, then it displays 'Ln 1, Col 1' and '0 lines'", () => {
        render(<EditorStatusBar cursor={{ line: 1, column: 1 }} lineCount={0} />);

        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent(
            "Ln 1, Col 1"
        );
        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent(
            "0 lines"
        );
    });

    it("given custom spaces and encoding props, when rendered, then it displays the provided values", () => {
        render(
            <EditorStatusBar
                cursor={{ line: 1, column: 1 }}
                lineCount={1}
                spaces={4}
                encoding="UTF-16"
            />
        );

        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent(
            "Spaces: 4"
        );
        expect(screen.getByTestId("editor-status-bar")).toHaveTextContent(
            "UTF-16"
        );
    });
});
