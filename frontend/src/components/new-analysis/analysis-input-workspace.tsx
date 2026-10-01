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
export function AnalysisInputWorkspace() {
    const [inputMethod, setInputMethod] = useState<AnalysisInputMethod>("upload");

    return (
        <section data-testid="analysis-input-workspace" className="flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-surface p-6">
            <InputMethodTabs value={inputMethod} onChange={setInputMethod} />
            {inputMethod === "upload" ? <FileUploadPanelPlaceholder /> : <CodeSnippetInput />}
        </section>
    );
}
