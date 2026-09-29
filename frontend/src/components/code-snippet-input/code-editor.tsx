import { useEffect, useRef } from "react";
import { defaultLanguage } from "@/lib/languages";
import Editor, { type Monaco } from "@monaco-editor/react";
import { Loader2 } from "lucide-react";

export interface CursorPosition {
    line: number;
    column: number;
}

/** Minimal structural subset of Monaco's real `editor.IStandaloneCodeEditor` that this component relies on. */
interface MonacoCodeEditor {
    onDidChangeCursorPosition: (
        listener: (event: { position: { lineNumber: number; column: number } }) => void
    ) => { dispose: () => void };
    onDidFocusEditorWidget?: (listener: () => void) => { dispose: () => void };
    onDidBlurEditorWidget?: (listener: () => void) => { dispose: () => void };
}

export interface CodeEditorProps {
    value: string;
    onChange: (value: string) => void;
    onCursorChange?: (position: CursorPosition) => void;
    /** Called whenever the Monaco editor widget itself gains/loses focus. */
    onFocusChange?: (focused: boolean) => void;
    language?: string;
    maxHeight?: number | string;
    /** Locks the editor to read-only, used for the disabled and loading interaction states. */
    readOnly?: boolean;
    /** Shows a loading indicator in place of the placeholder while content is being loaded/restored. */
    loading?: boolean;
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
    onFocusChange,
    language = defaultLanguage,
    maxHeight = 400,
    readOnly,
    loading,
}: CodeEditorProps) {
    const isEmpty = value.length === 0;
    const cursorSubscriptionRef = useRef<{ dispose(): void } | null>(null);
    const focusSubscriptionRef = useRef<{ dispose(): void } | null>(null);
    const blurSubscriptionRef = useRef<{ dispose(): void } | null>(null);

    useEffect(() => {
        return () => {
            cursorSubscriptionRef.current?.dispose();
            focusSubscriptionRef.current?.dispose();
            blurSubscriptionRef.current?.dispose();
        };
    }, []);

    const handleMount = (editor: MonacoCodeEditor) => {
        cursorSubscriptionRef.current = editor.onDidChangeCursorPosition((event) => {
            onCursorChange?.({
                line: event.position.lineNumber,
                column: event.position.column,
            });
        });
        focusSubscriptionRef.current = editor.onDidFocusEditorWidget?.(() => {
            onFocusChange?.(true);
        }) ?? null;
        blurSubscriptionRef.current = editor.onDidBlurEditorWidget?.(() => {
            onFocusChange?.(false);
        }) ?? null;
    };

    return (
        <div
            data-testid="code-editor-container"
            className="relative bg-surface-raised"
            style={{ height: maxHeight, maxHeight, overflow: "auto" }}
        >
            {loading ? (
                <div
                    data-testid="editor-loading-indicator"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center gap-2 whitespace-pre-wrap p-3 font-mono text-sm text-muted-foreground"
                >
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Loading…
                </div>
            ) : isEmpty ? (
                <div
                    data-testid="editor-placeholder"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 whitespace-pre-wrap p-3 font-mono text-sm text-muted-foreground"
                >
                    {EMPTY_PLACEHOLDER}
                </div>
            ) : null}
            <div className="verify-code-editor h-full">
                <Editor
                    value={value}
                    language={language}
                    theme="verifyDark"
                    height="100%"
                    beforeMount={handleBeforeMount}
                    onChange={(newValue) => onChange(newValue ?? "")}
                    onMount={handleMount}
                    options={{ minimap: { enabled: false }, readOnly }}
                />
            </div>
        </div>
    );
}
