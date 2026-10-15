import { useRef } from "react";
import type { KeyboardEvent } from "react";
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

/** Stable id for a tab button, referenced by its panel's `aria-labelledby`. */
export function inputMethodTabId(value: AnalysisInputMethod) {
    return `input-method-tab-${value}`;
}

/** Stable id for a tab's panel, referenced by the tab's `aria-controls`. */
export function inputMethodTabPanelId(value: AnalysisInputMethod) {
    return `input-method-panel-${value}`;
}

/**
 * Tab control for switching the active input method on the New Analysis
 * page (FE-04A, subtask 2). Defaults to File Upload; see the owning
 * AnalysisInputWorkspace for the default state.
 *
 * Implements the WAI-ARIA APG Tabs pattern with automatic activation and a
 * roving tabIndex (FE-04D): only the selected tab is in the Tab order;
 * Left/Right (and Up/Down) move focus between tabs and activate the newly
 * focused tab, Home/End jump to the first/last tab.
 */
export function InputMethodTabs({ value, onChange }: InputMethodTabsProps) {
    const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

    const activateByIndex = (index: number) => {
        const nextTab = TABS[index];
        tabRefs.current[index]?.focus();
        onChange(nextTab.value);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
        switch (event.key) {
            case "ArrowRight":
            case "ArrowDown":
                event.preventDefault();
                activateByIndex((index + 1) % TABS.length);
                break;
            case "ArrowLeft":
            case "ArrowUp":
                event.preventDefault();
                activateByIndex((index - 1 + TABS.length) % TABS.length);
                break;
            case "Home":
                event.preventDefault();
                activateByIndex(0);
                break;
            case "End":
                event.preventDefault();
                activateByIndex(TABS.length - 1);
                break;
            default:
                break;
        }
    };

    return (
        <div role="tablist" data-testid="input-method-tabs" className="flex w-full gap-1 rounded-lg border border-line bg-canvas p-1">
            {TABS.map(({ value: tabValue, label, Icon }, index) => {
                const isActive = value === tabValue;

                return (
                    <button
                        key={tabValue}
                        ref={(element) => {
                            tabRefs.current[index] = element;
                        }}
                        type="button"
                        role="tab"
                        id={inputMethodTabId(tabValue)}
                        data-testid={`input-method-tab-${tabValue}`}
                        aria-selected={isActive}
                        aria-controls={inputMethodTabPanelId(tabValue)}
                        tabIndex={isActive ? 0 : -1}
                        className={
                            isActive
                                ? "flex min-w-0 flex-1 items-center justify-center gap-2 rounded-md border border-brand bg-surface-raised px-4 py-2 text-sm font-medium text-foreground"
                                : "flex min-w-0 flex-1 items-center justify-center gap-2 rounded-md border border-transparent px-4 py-2 text-sm font-medium text-subtle"
                        }
                        onClick={() => onChange(tabValue)}
                        onKeyDown={(event) => handleKeyDown(event, index)}
                    >
                        <Icon className={isActive ? "size-4 shrink-0 text-brand" : "size-4 shrink-0 text-subtle"} />
                        <span className="min-w-0 sr-only sm:not-sr-only sm:truncate">{label}</span>
                    </button>
                );
            })}
        </div>
    );
}
