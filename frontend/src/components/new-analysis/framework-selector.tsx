import { ChevronDown } from "lucide-react";
import { FRAMEWORK_OPTIONS } from "@/lib/frameworks";
import { cn } from "@/lib/utils";

export interface FrameworkSelectorProps {
    value: string;
    onChange: (value: string) => void;
    className?: string;
}

/**
 * "Framework" dropdown for ProjectContextCard (FE-04E). Uses the same
 * styled native `<select>` approach as code-snippet-input's
 * LanguageSelector, so keyboard interaction (arrow keys, typeahead,
 * Home/End) comes from the browser's native select behavior rather than a
 * custom listbox.
 */
export function FrameworkSelector({ value, onChange, className }: FrameworkSelectorProps) {
    return (
        <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
            <label htmlFor="project-context-framework" className="text-sm font-medium text-muted-foreground">
                Framework
            </label>
            <div className="relative min-w-0">
                <select
                    id="project-context-framework"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    className={cn(
                        "h-10 w-full min-w-0 appearance-none rounded-md border border-line bg-surface-raised pl-3 pr-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand",
                        value === "" ? "text-subtle" : "text-foreground"
                    )}
                >
                    <option value="" className="text-subtle">
                        Select a framework
                    </option>
                    {FRAMEWORK_OPTIONS.map((framework) => (
                        <option key={framework} value={framework} className="text-foreground">
                            {framework}
                        </option>
                    ))}
                </select>
                <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle"
                />
            </div>
        </div>
    );
}
