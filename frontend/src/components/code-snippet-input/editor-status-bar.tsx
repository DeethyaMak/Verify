export interface EditorStatusBarProps {
    cursor: { line: number; column: number };
    lineCount: number;
    spaces?: number;
    encoding?: string;
}

/**
 * Bottom status bar for the code editor, matching docs/issues/Code Snippet.png
 * and the EditorStatusBar spec in .github/skills/SKILL.md: cursor position,
 * indentation width, encoding, and total line count. No raw character count.
 */
export function EditorStatusBar({
    cursor,
    lineCount,
    spaces = 2,
    encoding = "UTF-8",
}: EditorStatusBarProps) {
    return (
        <div
            data-testid="editor-status-bar"
            className="flex items-center justify-between rounded-b-[12px] border-t border-line bg-surface-raised px-3 py-1.5 font-mono text-[10px] text-subtle"
        >
            <span>
                Ln {cursor.line}, Col {cursor.column}
            </span>
            <span>
                Spaces: {spaces} &nbsp;&nbsp; {encoding} &nbsp;&nbsp; {lineCount}{" "}
                {lineCount === 1 ? "line" : "lines"}
            </span>
        </div>
    );
}
