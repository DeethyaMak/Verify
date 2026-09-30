import { useEffect, useMemo, useState } from "react";
import { CodeEditor, type CursorPosition } from "@/components/code-snippet-input/code-editor";
import { CodeInputHeader } from "@/components/code-snippet-input/code-input-header";
import { EditorStatusBar } from "@/components/code-snippet-input/editor-status-bar";
import { ValidationMessage } from "@/components/code-snippet-input/validation-message";
import { formatCode } from "@/lib/formatting";
import { detectIndentSpaces } from "@/lib/indentation";
import { defaultLanguage, getDefaultFileName, type SupportedLanguage } from "@/lib/languages";
import { cn } from "@/lib/utils";
import { validateCodeInput, type CodeInputValidationResult } from "@/lib/validation";

export interface CodeSnippetInputProps {
    value?: string;
    onChange?: (value: string) => void;
    language?: SupportedLanguage;
    onLanguageChange?: (language: SupportedLanguage) => void;
    fileName?: string;
    maxHeight?: number | string;
    /** Locks the entire input (editor, language selector, format action) as unavailable. Takes priority over every other visual state. */
    disabled?: boolean;
    /**
     * Indicates content is being loaded/restored (e.g. an existing snippet or
     * externally supplied code), independent of the FE-02E format-in-progress
     * (`isFormatting`) state. Not intended for the Analyze Code submission
     * flow, which is page-level state owned outside this component.
     */
    loading?: boolean;
    /**
     * Externally supplied error (e.g. a load failure), shown alongside or in
     * place of internal validation errors. Takes precedence over the
     * internal validation message when both are present. Never mutates or
     * clears the current code value.
     */
    error?: string | null;
    /** Hides the file name's pending-analysis dot once the snippet has been analyzed. */
    isAnalyzed?: boolean;
    /**
     * Called whenever the computed validation result changes, so a
     * parent-rendered "Analyze Code" action (e.g. FE-04D's
     * StartAnalysisButton) can be disabled/enabled without duplicating
     * validation logic.
     */
    onValidationChange?: (result: CodeInputValidationResult) => void;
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
    fileName,
    maxHeight,
    disabled,
    loading,
    error,
    isAnalyzed,
    onValidationChange,
}: CodeSnippetInputProps) {
    const [internalValue, setInternalValue] = useState("");
    const [internalLanguage, setInternalLanguage] = useState<SupportedLanguage>(defaultLanguage);
    const [isFormatting, setIsFormatting] = useState(false);
    const [formatError, setFormatError] = useState<string | null>(null);
    const [cursor, setCursor] = useState<CursorPosition>({ line: 1, column: 1 });
    /** Tracks focus of the Monaco editor widget itself, not the header controls. */
    const [isEditorFocused, setIsEditorFocused] = useState(false);

    const isControlled = controlledValue !== undefined;
    const value = isControlled ? controlledValue : internalValue;

    const isLanguageControlled = controlledLanguage !== undefined;
    const language = isLanguageControlled ? controlledLanguage : internalLanguage;
    const resolvedFileName = fileName ?? getDefaultFileName(language);
    const isBlank = value.trim().length === 0;
    const spaces = useMemo(() => detectIndentSpaces(value), [value]);
    const validation = useMemo(() => validateCodeInput(value, language), [value, language]);

    /**
     * Effective error message, combining the externally supplied `error`
     * prop with internal validation: the external error takes precedence
     * when present, since it typically reflects a more specific/urgent
     * failure (e.g. a load failure) than generic input validation.
     */
    const effectiveErrorMessage = error ?? (validation.isValid ? null : validation.message);
    const hasError = Boolean(effectiveErrorMessage);
    /** Populated is defined as meaningful non-whitespace content; whitespace-only input is treated as empty. */
    const isPopulated = !isBlank;

    /**
     * Resolved interaction state, in priority order (FE-02D): Disabled >
     * Loading > Error > Focused > Populated > Default.
     */
    const visualState: "disabled" | "loading" | "error" | "focused" | "populated" | "default" = disabled
        ? "disabled"
        : loading
            ? "loading"
            : hasError
                ? "error"
                : isEditorFocused
                    ? "focused"
                    : isPopulated
                        ? "populated"
                        : "default";
    const controlsDisabled = disabled || loading;
    const isReadOnly = disabled || loading;

    useEffect(() => {
        onValidationChange?.(validation);
        // `onValidationChange` is intentionally excluded: notifications should fire
        // only when the computed validation result changes, not on every parent
        // re-render that passes a new callback identity.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [validation]);

    const handleChange = (newValue: string) => {
        if (disabled || loading) {
            return;
        }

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

    const handleFormat = () => {
        if (disabled || loading || isBlank || isFormatting) {
            return;
        }

        setIsFormatting(true);
        setFormatError(null);

        try {
            const formatted = formatCode(value, language);
            if (formatted !== value) {
                handleChange(formatted);
            }
        } catch {
            setFormatError("Formatting failed. Original code was preserved.");
        } finally {
            setIsFormatting(false);
        }
    };

    return (
        <div
            data-testid="code-snippet-input"
            data-state={visualState}
            className={cn(
                "overflow-hidden rounded-[12px] border transition-colors",
                visualState === "disabled"
                    ? "border-line opacity-50 cursor-not-allowed"
                    : visualState === "loading"
                        ? "border-line cursor-wait"
                        : visualState === "error"
                            ? "border-destructive"
                            : visualState === "focused"
                                ? "border-brand ring-2 ring-ring/40"
                                : "border-line"
            )}
        >
            <CodeInputHeader
                fileName={resolvedFileName}
                language={language}
                onLanguageChange={handleLanguageChange}
                onFormat={handleFormat}
                isFormatting={isFormatting}
                formatDisabled={isBlank || isFormatting}
                controlsDisabled={controlsDisabled}
                isAnalyzed={isAnalyzed}
                hasError={hasError}
            />
            <CodeEditor
                value={value}
                onChange={handleChange}
                onCursorChange={setCursor}
                language={language}
                maxHeight={maxHeight}
                readOnly={isReadOnly}
                loading={loading}
                onFocusChange={setIsEditorFocused}
            />
            {formatError ? (
                <div
                    role="alert"
                    className="border-t border-line bg-surface-raised px-3 py-2 text-xs text-warning"
                >
                    {formatError}
                </div>
            ) : null}
            <EditorStatusBar
                cursor={cursor}
                lineCount={countLines(value)}
                spaces={spaces}
            />
            <ValidationMessage message={effectiveErrorMessage} />
        </div>
    );
}

