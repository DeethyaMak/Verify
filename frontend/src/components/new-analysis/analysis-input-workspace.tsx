import { useState } from "react";
import type { FileUploadValidation, UploadLimits } from "@/components/code-file-upload/file-validation";
import { CodeSnippetInput } from "@/components/code-snippet-input/code-snippet-input";
import { FileUploadPanel } from "@/components/code-file-upload/file-upload-panel";
import {
    InputMethodTabs,
    inputMethodTabId,
    inputMethodTabPanelId,
    type AnalysisInputMethod,
} from "@/components/new-analysis/input-method-tabs";
import type { SupportedLanguage } from "@/lib/languages";
import type { CodeInputValidationResult } from "@/lib/validation";

/**
 * Left-column workspace of the New Analysis page (FE-04A).
 * Composes InputMethodTabs with the active input: CodeSnippetInput, or a
 * FileUploadPanel for local source-file selection.
 * Defaults to File Upload on initial render.
 */
export interface AnalysisInputWorkspaceProps {
    /** Controlled active input method; omit to let the workspace manage its own state (defaults to "upload"). */
    inputMethod?: AnalysisInputMethod;
    /** Notified whenever the active input method changes, whether controlled or uncontrolled. */
    onInputMethodChange?: (inputMethod: AnalysisInputMethod) => void;
    /** Selected source files; omit to let the workspace manage the selection. */
    files?: File[];
    /** Notified whenever selected source files change. */
    onFilesChange?: (files: File[]) => void;
    /** Notified after file selection/removal with the current readiness and rejection messages. */
    onFileValidationChange?: (validation: FileUploadValidation) => void;
    /** Overrides the default upload limits (e.g. `{ maxFiles: 1 }`). */
    fileLimits?: UploadLimits;
    /** Controlled snippet text/language; omit to let CodeSnippetInput manage its own state. */
    snippet?: string;
    onSnippetChange?: (value: string) => void;
    snippetLanguage?: SupportedLanguage;
    onSnippetLanguageChange?: (language: SupportedLanguage) => void;
    onSnippetValidationChange?: (result: CodeInputValidationResult) => void;
    /** Locks both inputs, e.g. while an analysis request is in flight. */
    disabled?: boolean;
}

export function AnalysisInputWorkspace({
    inputMethod: controlledInputMethod,
    onInputMethodChange,
    files: controlledFiles,
    onFilesChange,
    onFileValidationChange,
    fileLimits,
    snippet,
    onSnippetChange,
    snippetLanguage,
    onSnippetLanguageChange,
    onSnippetValidationChange,
    disabled,
}: AnalysisInputWorkspaceProps = {}) {
    // Supports both controlled (NewAnalysisPage passes inputMethod/onInputMethodChange
    // so the page header can react to tab changes) and uncontrolled (internal state)
    // operation, so existing standalone tests/usages that don't pass these props keep working.
    const [internalInputMethod, setInternalInputMethod] = useState<AnalysisInputMethod>("upload");
    const isControlled = controlledInputMethod !== undefined;
    const inputMethod = isControlled ? controlledInputMethod : internalInputMethod;
    const [internalFiles, setInternalFiles] = useState<File[]>([]);
    const files = controlledFiles ?? internalFiles;

    const handleFilesChange = (nextFiles: File[]) => {
        if (controlledFiles === undefined) {
            setInternalFiles(nextFiles);
        }
        onFilesChange?.(nextFiles);
    };

    const handleInputMethodChange = (nextInputMethod: AnalysisInputMethod) => {
        if (!isControlled) {
            setInternalInputMethod(nextInputMethod);
        }
        onInputMethodChange?.(nextInputMethod);
    };

    return (
        <section data-testid="analysis-input-workspace" className="flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-surface p-6">
            <InputMethodTabs value={inputMethod} onChange={handleInputMethodChange} />
            <div
                id={inputMethodTabPanelId(inputMethod)}
                role="tabpanel"
                aria-labelledby={inputMethodTabId(inputMethod)}
                className="contents"
            >
                {inputMethod === "upload"
                    ? (
                        <FileUploadPanel
                            files={files}
                            onFilesChange={handleFilesChange}
                            onValidationChange={onFileValidationChange}
                            limits={fileLimits}
                            disabled={disabled}
                        />
                    )
                    : (
                        <CodeSnippetInput
                            value={snippet}
                            onChange={onSnippetChange}
                            language={snippetLanguage}
                            onLanguageChange={onSnippetLanguageChange}
                            onValidationChange={onSnippetValidationChange}
                            disabled={disabled}
                        />
                    )}
            </div>
        </section>
    );
}
