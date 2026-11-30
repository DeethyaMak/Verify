import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { FRAMEWORK_OPTIONS } from "@/lib/frameworks";

export interface ProjectFormValues {
    name: string;
    primary_goal: string;
    framework: string;
}

export interface ProjectFormProps {
    initial?: Partial<ProjectFormValues>;
    submitLabel: string;
    /** Rejects with a readable message when the backend refuses (e.g. a name already in use). */
    onSubmit: (values: ProjectFormValues) => Promise<void>;
    onCancel?: () => void;
}

const FIELD =
    "h-10 w-full rounded-md border border-line bg-surface-raised px-3 text-sm text-foreground outline-none placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-brand";

/** Name, goal and framework of a project; used to create one and to edit it. */
export function ProjectForm({ initial, submitLabel, onSubmit, onCancel }: ProjectFormProps) {
    const [values, setValues] = useState<ProjectFormValues>({
        name: initial?.name ?? "",
        primary_goal: initial?.primary_goal ?? "",
        framework: initial?.framework ?? "",
    });
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const set = (key: keyof ProjectFormValues) => (value: string) => setValues((current) => ({ ...current, [key]: value }));

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (!values.name.trim()) {
            setError("Give the project a name.");
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await onSubmit({ ...values, name: values.name.trim() });
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not save the project.");
        } finally {
            setBusy(false);
        }
    };

    // A framework saved earlier may no longer be one of the options; keep it selectable.
    const frameworks = values.framework && !FRAMEWORK_OPTIONS.includes(values.framework)
        ? [values.framework, ...FRAMEWORK_OPTIONS]
        : FRAMEWORK_OPTIONS;

    return (
        <form onSubmit={submit} className="flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4">
            <div className="grid gap-4 sm:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="project-form-name" className="text-sm font-medium text-muted-foreground">
                        Project name
                    </label>
                    <input id="project-form-name" value={values.name} onChange={(e) => set("name")(e.target.value)} placeholder="e.g., Authentication Service" className={FIELD} />
                </div>
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="project-form-goal" className="text-sm font-medium text-muted-foreground">
                        Primary goal
                    </label>
                    <input id="project-form-goal" value={values.primary_goal} onChange={(e) => set("primary_goal")(e.target.value)} placeholder="e.g., Security and release readiness" className={FIELD} />
                </div>
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="project-form-framework" className="text-sm font-medium text-muted-foreground">
                        Framework
                    </label>
                    <select id="project-form-framework" value={values.framework} onChange={(e) => set("framework")(e.target.value)} className={FIELD}>
                        <option value="">No framework</option>
                        {frameworks.map((framework) => (
                            <option key={framework} value={framework}>
                                {framework}
                            </option>
                        ))}
                    </select>
                </div>
            </div>
            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
            <div className="flex gap-3">
                <Button type="submit" disabled={busy}>
                    {busy ? "Saving…" : submitLabel}
                </Button>
                {onCancel && (
                    <Button type="button" variant="ghost" onClick={onCancel}>
                        Cancel
                    </Button>
                )}
            </div>
        </form>
    );
}
