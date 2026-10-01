/**
 * Layout placeholder for the project context sidebar card (FE-04A,
 * subtask 3). Preserves the approved card structure and spacing — no real
 * form fields or validation yet (see FE-04A Scope Clarifications).
 */
export function ProjectContextCard() {
    return (
        <section
            data-testid="project-context-card"
            className="rounded-2xl border border-line bg-surface-raised p-5"
        >
            <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-medium text-foreground">Project context</h2>
                <span className="text-xs font-semibold uppercase tracking-wide text-subtle">
                    Optional
                </span>
            </div>
            <div className="mt-4 h-40 rounded-lg border border-dashed border-line" />
        </section>
    );
}
