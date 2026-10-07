import { Code2, UploadCloud, type LucideIcon } from "lucide-react";

export type AnalysisInputMethod = "upload" | "snippet";

export interface InputMethodTabsProps {
    value: AnalysisInputMethod;
    onChange: (value: AnalysisInputMethod) => void;
}

interface TabDefinition {
    value: AnalysisInputMethod;
    label: string;
    Icon: LucideIcon;
}

const TABS: TabDefinition[] = [
    { value: "upload", label: "File upload", Icon: UploadCloud },
    { value: "snippet", label: "Paste code", Icon: Code2 },
];

/**
 * Tab control for switching the active input method on the New Analysis
 * page (FE-04A, subtask 2). Defaults to File Upload; see the owning
 * AnalysisInputWorkspace for the default state.
 *
 * Note: full ARIA tab keyboard semantics (arrow-key roving focus) are out
 * of scope here and belong to FE-04C ("Tabs use appropriate ARIA
 * semantics"); native button focus/Enter/Space activation already works.
 */
export function InputMethodTabs({ value, onChange }: InputMethodTabsProps) {
    return (
        <div role="tablist" data-testid="input-method-tabs" className="flex w-full gap-1 rounded-lg border border-line bg-canvas p-1">
            {TABS.map(({ value: tabValue, label, Icon }) => {
                const isActive = value === tabValue;

                return (
                    <button
                        key={tabValue}
                        type="button"
                        role="tab"
                        data-testid={`input-method-tab-${tabValue}`}
                        aria-selected={isActive}
                        className={
                            isActive
                                ? "flex flex-1 items-center justify-center gap-2 rounded-md border border-brand bg-surface-raised px-4 py-2 text-sm font-medium text-foreground"
                                : "flex flex-1 items-center justify-center gap-2 rounded-md border border-transparent px-4 py-2 text-sm font-medium text-subtle"
                        }
                        onClick={() => onChange(tabValue)}
                    >
                        <Icon className={isActive ? "size-4 text-brand" : "size-4 text-subtle"} />
                        {label}
                    </button>
                );
            })}
        </div>
    );
}
