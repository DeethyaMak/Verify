import { useState } from "react";
import { CodeEditor, type CursorPosition } from "@/components/code-snippet-input/code-editor";
import { EditorStatusBar } from "@/components/code-snippet-input/editor-status-bar";
import { defaultLanguage } from "@/fixtures/exampleSnippets";

export interface CodeSnippetInputProps {
    value?: string;
    onChange?: (value: string) => void;
    language?: string;
    maxHeight?: number | string;
}

function countLines(value: string) {
    return value.length === 0 ? 0 : value.split("\n").length;
}

/**
 * Self-contained, reusable code snippet input surface: composes CodeEditor
 * and EditorStatusBar, tracks cursor position and line count, and works
 * standalone with no backend or analysis-page dependency. Supports both
 * controlled (value/onChange) and uncontrolled usage.
 */
export function CodeSnippetInput({
    value: controlledValue,
    onChange,
    language = defaultLanguage,
    maxHeight,
}: CodeSnippetInputProps) {
    const [internalValue, setInternalValue] = useState("");
    const [cursor, setCursor] = useState<CursorPosition>({ line: 1, column: 1 });

    const isControlled = controlledValue !== undefined;
    const value = isControlled ? controlledValue : internalValue;

    const handleChange = (newValue: string) => {
        if (!isControlled) {
            setInternalValue(newValue);
        }
        onChange?.(newValue);
    };

    return (
        <div data-testid="code-snippet-input">
            <CodeEditor
                value={value}
                onChange={handleChange}
                onCursorChange={setCursor}
                language={language}
                maxHeight={maxHeight}
            />
            <EditorStatusBar cursor={cursor} lineCount={countLines(value)} />
        </div>
    );
}
