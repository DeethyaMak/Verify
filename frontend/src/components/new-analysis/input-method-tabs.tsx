import { Code2, UploadCloud } from "lucide-react";

export type AnalysisInputMethod = "upload" | "snippet";

export interface InputMethodTabsProps {
    value: AnalysisInputMethod;
    onChange: (value: AnalysisInputMethod) => void;
}

/**
 * Tab control for switching the active input method on the New Analysis
 * page (FE-04A, subtask 2). Defaults to File Upload; see the owning
 * AnalysisInputWorkspace for the default state.
 */
export function InputMethodTabs({ value, onChange }: InputMethodTabsProps) {
    return (
        <div role="tablist" data-testid="input-method-tabs" className="flex w-full gap-1 rounded-lg border border-line bg-canvas p-1">
            <button
                type="button"
                role="tab"
                data-testid="input-method-tab-upload"
                aria-selected={value === "upload"}
                className={
                    value === "upload"
                        ? "flex flex-1 items-center justify-center gap-2 rounded-md border border-brand bg-surface-raised px-4 py-2 text-sm font-medium text-foreground"
                        : "flex flex-1 items-center justify-center gap-2 rounded-md border border-transparent px-4 py-2 text-sm font-medium text-subtle"
                }
                onClick={() => onChange("upload")}
            >
                <UploadCloud className={value === "upload" ? "size-4 text-brand" : "size-4 text-subtle"} />
                File upload
            </button>
            <button
                type="button"
                role="tab"
                data-testid="input-method-tab-snippet"
                aria-selected={value === "snippet"}
                className={
                    value === "snippet"
                        ? "flex flex-1 items-center justify-center gap-2 rounded-md border border-brand bg-surface-raised px-4 py-2 text-sm font-medium text-foreground"
                        : "flex flex-1 items-center justify-center gap-2 rounded-md border border-transparent px-4 py-2 text-sm font-medium text-subtle"
                }
                onClick={() => onChange("snippet")}
            >
                <Code2 className={value === "snippet" ? "size-4 text-brand" : "size-4 text-subtle"} />
                Paste code
            </button>
        </div>
    );
}
