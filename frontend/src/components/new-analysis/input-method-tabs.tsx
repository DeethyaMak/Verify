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
        <div role="tablist" data-testid="input-method-tabs" className="inline-flex gap-1 rounded-lg border border-line bg-surface p-1">
            <button
                type="button"
                role="tab"
                data-testid="input-method-tab-upload"
                aria-selected={value === "upload"}
                className={
                    value === "upload"
                        ? "rounded-md bg-surface-raised px-3 py-1.5 text-sm font-medium text-foreground"
                        : "rounded-md px-3 py-1.5 text-sm font-medium text-subtle"
                }
                onClick={() => onChange("upload")}
            >
                File Upload
            </button>
            <button
                type="button"
                role="tab"
                data-testid="input-method-tab-snippet"
                aria-selected={value === "snippet"}
                className={
                    value === "snippet"
                        ? "rounded-md bg-surface-raised px-3 py-1.5 text-sm font-medium text-foreground"
                        : "rounded-md px-3 py-1.5 text-sm font-medium text-subtle"
                }
                onClick={() => onChange("snippet")}
            >
                Paste Code
            </button>
        </div>
    );
}
