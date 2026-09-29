import { useState } from "react";
import { CodeEditor, type CursorPosition } from "@/components/code-snippet-input/code-editor";
import { EditorStatusBar } from "@/components/code-snippet-input/editor-status-bar";
import { LanguageSelector } from "@/components/code-snippet-input/language-selector";
import { defaultLanguage, type SupportedLanguage } from "@/lib/languages";

export interface CodeSnippetInputProps {
    value?: string;
    onChange?: (value: string) => void;
    language?: SupportedLanguage;
    onLanguageChange?: (language: SupportedLanguage) => void;
    maxHeight?: number | string;
}

function countLines(value: string) {
    return value.length === 0 ? 0 : value.split("\n").length;
}

/**
 * Self-contained, reusable code snippet input surface: composes
 * LanguageSelector, CodeEditor, and EditorStatusBar, tracks cursor position
 * and line count, and works standalone with no backend or analysis-page
 * dependency. Supports both controlled and uncontrolled usage for both the
 * snippet value and the selected language.
 */
export function CodeSnippetInput({
    value: controlledValue,
    onChange,
    language: controlledLanguage,
    onLanguageChange,
    maxHeight,
}: CodeSnippetInputProps) {
    const [internalValue, setInternalValue] = useState("");
    const [internalLanguage, setInternalLanguage] = useState<SupportedLanguage>(defaultLanguage);
    const [cursor, setCursor] = useState<CursorPosition>({ line: 1, column: 1 });

    const isControlled = controlledValue !== undefined;
    const value = isControlled ? controlledValue : internalValue;

    const isLanguageControlled = controlledLanguage !== undefined;
    const language = isLanguageControlled ? controlledLanguage : internalLanguage;

    const handleChange = (newValue: string) => {
        if (!isControlled) {
            setInternalValue(newValue);
        }
        onChange?.(newValue);
    };

    const handleLanguageChange = (newLanguage: SupportedLanguage) => {
        if (!isLanguageControlled) {
            setInternalLanguage(newLanguage);
        }
        onLanguageChange?.(newLanguage);
    };

    return (
        <div
            data-testid="code-snippet-input"
            className="overflow-hidden rounded-[12px] border border-line"
        >
            <div
                data-testid="code-snippet-toolbar"
                className="flex items-center justify-end border-b border-line bg-surface-raised px-3 py-2"
            >
                <LanguageSelector value={language} onChange={handleLanguageChange} />
            </div>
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

