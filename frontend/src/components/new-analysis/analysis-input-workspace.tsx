import { useState } from "react";
import { CodeSnippetInput } from "@/components/code-snippet-input/code-snippet-input";
import { FileUploadPanelPlaceholder } from "@/components/new-analysis/file-upload-panel-placeholder";
import { InputMethodTabs, type AnalysisInputMethod } from "@/components/new-analysis/input-method-tabs";

/**
 * Left-column workspace of the New Analysis page (FE-04A).
 * Composes InputMethodTabs with the active input: CodeSnippetInput, or a
 * temporary FileUploadPanel placeholder (see FE-04A Scope Clarifications).
 * Defaults to File Upload on initial render.
 */
export interface AnalysisInputWorkspaceProps {
    /** Controlled active input method; omit to let the workspace manage its own state (defaults to "upload"). */
    inputMethod?: AnalysisInputMethod;
    /** Notified whenever the active input method changes, whether controlled or uncontrolled. */
    onInputMethodChange?: (inputMethod: AnalysisInputMethod) => void;
}

export function AnalysisInputWorkspace({ inputMethod: controlledInputMethod, onInputMethodChange }: AnalysisInputWorkspaceProps = {}) {
    // Supports both controlled (NewAnalysisPage passes inputMethod/onInputMethodChange
    // so the page header can react to tab changes) and uncontrolled (internal state)
    // operation, so existing standalone tests/usages that don't pass these props keep working.
    const [internalInputMethod, setInternalInputMethod] = useState<AnalysisInputMethod>("upload");
    const isControlled = controlledInputMethod !== undefined;
    const inputMethod = isControlled ? controlledInputMethod : internalInputMethod;

    const handleInputMethodChange = (nextInputMethod: AnalysisInputMethod) => {
        if (!isControlled) {
            setInternalInputMethod(nextInputMethod);
        }
        onInputMethodChange?.(nextInputMethod);
    };

    return (
        <section data-testid="analysis-input-workspace" className="flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-surface p-6">
            <InputMethodTabs value={inputMethod} onChange={handleInputMethodChange} />
            {inputMethod === "upload" ? <FileUploadPanelPlaceholder /> : <CodeSnippetInput />}
        </section>
    );
}
