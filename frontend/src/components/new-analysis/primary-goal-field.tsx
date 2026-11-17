import { cn } from "@/lib/utils";

export interface PrimaryGoalFieldProps {
    value: string;
    onChange: (value: string) => void;
    className?: string;
}

/** "Primary goal" field for ProjectContextCard (FE-04E). */
export function PrimaryGoalField({ value, onChange, className }: PrimaryGoalFieldProps) {
    return (
        <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
            <label htmlFor="project-context-goal" className="text-sm font-medium text-muted-foreground">
                Primary goal
            </label>
            <input
                id="project-context-goal"
                type="text"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder="e.g., Security and release readiness"
                className="h-10 w-full min-w-0 rounded-md border border-line bg-surface-raised px-3 text-sm text-foreground outline-none placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-brand"
            />
        </div>
    );
}
