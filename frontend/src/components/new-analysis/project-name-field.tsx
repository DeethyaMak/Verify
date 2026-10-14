import { cn } from "@/lib/utils";

export interface ProjectNameFieldProps {
    value: string;
    onChange: (value: string) => void;
    className?: string;
}

/**
 * "Project name" field for ProjectContextCard (FE-04E). Keeps the helper
 * text ("Used to organize this analysis.") from the approved design below
 * the input.
 */
export function ProjectNameField({ value, onChange, className }: ProjectNameFieldProps) {
    return (
        <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
            <label htmlFor="project-context-name" className="text-sm font-medium text-muted-foreground">
                Project name
            </label>
            <input
                id="project-context-name"
                type="text"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder="e.g., Authentication Service"
                className="h-10 w-full min-w-0 rounded-md border border-line bg-surface-raised px-3 text-sm text-foreground outline-none placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-brand"
            />
            <p className="text-xs text-subtle">Used to organize this analysis.</p>
        </div>
    );
}
