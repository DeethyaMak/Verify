import { useEffect, useRef } from "react";
import { defaultLanguage } from "@/lib/languages";
import Editor, { type Monaco } from "@monaco-editor/react";

export interface CursorPosition {
    line: number;
    column: number;
}

/** Minimal structural subset of Monaco's real `editor.IStandaloneCodeEditor` that this component relies on. */
interface MonacoCodeEditor {
    onDidChangeCursorPosition: (
        listener: (event: { position: { lineNumber: number; column: number } }) => void
    ) => { dispose: () => void };
}

export interface CodeEditorProps {
    value: string;
    onChange: (value: string) => void;
    onCursorChange?: (position: CursorPosition) => void;
    language?: string;
    maxHeight?: number | string;
}

/** Registers the dark `verifyTheme` Monaco theme before the editor mounts. */
function handleBeforeMount(monaco: Monaco) {
    monaco.editor.defineTheme("verifyDark", {
        base: "vs-dark",
        inherit: true,
        rules: [],
        colors: {
            "editor.background": "#121927",
            "editor.foreground": "#F3F5FA",
            "editorLineNumber.foreground": "#707D93",
            "editorLineNumber.activeForeground": "#A8B2C5",
            "editorCursor.foreground": "#A79DFF",
            "editor.selectionBackground": "#25304766",
            "editor.inactiveSelectionBackground": "#25304744",
            "editorGutter.background": "#121927",
        },
    });
}

/** Static instructional placeholder shown when the editor is empty, per the design skill. */
const EMPTY_PLACEHOLDER = "Paste a function or module to analyze\u2026";

export function CodeEditor({
    value,
    onChange,
    onCursorChange,
    language = defaultLanguage,
    maxHeight = 400,
}: CodeEditorProps) {
    const isEmpty = value.length === 0;
    const cursorSubscriptionRef = useRef<{ dispose(): void } | null>(null);

    useEffect(() => {
        return () => cursorSubscriptionRef.current?.dispose();
    }, []);

    const handleMount = (editor: MonacoCodeEditor) => {
        cursorSubscriptionRef.current = editor.onDidChangeCursorPosition((event) => {
            onCursorChange?.({
                line: event.position.lineNumber,
                column: event.position.column,
            });
        });
    };

    return (
        <div
            data-testid="code-editor-container"
            className="relative rounded-[12px] border border-line bg-surface-raised"
            style={{ height: maxHeight, maxHeight, overflow: "auto" }}
        >
            {isEmpty && (
                <div
                    data-testid="editor-placeholder"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 whitespace-pre-wrap p-3 font-mono text-sm text-muted-foreground"
                >
                    {EMPTY_PLACEHOLDER}
                </div>
            )}
            <div className="verify-code-editor h-full">
                <Editor
                    value={value}
                    language={language}
                    theme="verifyDark"
                    height="100%"
                    beforeMount={handleBeforeMount}
                    onChange={(newValue) => onChange(newValue ?? "")}
                    onMount={handleMount}
                    options={{ minimap: { enabled: false } }}
                />
            </div>
        </div>
    );
}
