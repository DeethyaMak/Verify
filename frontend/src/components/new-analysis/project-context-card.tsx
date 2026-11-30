import { FrameworkSelector } from "@/components/new-analysis/framework-selector";
import { PrimaryGoalField } from "@/components/new-analysis/primary-goal-field";
import { ProjectNameField } from "@/components/new-analysis/project-name-field";
import type { ProjectContext } from "@/lib/project-context";

export interface ProjectContextCardProps {
    value: ProjectContext;
    onChange: (value: ProjectContext) => void;
}

/**
 * Sidebar card collecting optional project metadata (FE-04E) so Verify can
 * prioritize relevant standards and risks. State lives on NewAnalysisPage
 * (via AnalysisSidebar) — submitting this context to the backend is
 * FE-04G's responsibility, not this component's.
 */
export function ProjectContextCard({ value, onChange }: ProjectContextCardProps) {
    return (
        <section
            data-testid="project-context-card"
            className="rounded-2xl border border-line bg-surface-raised p-5"
        >
            <div className="flex items-start justify-between gap-2">
                <h2 className="text-[17px] font-medium text-foreground">Project context</h2>
                <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-subtle">
                    Optional
                </span>
            </div>
            <p className="mt-2 text-sm text-subtle">
                A little context helps Verify prioritize relevant standards and risks.
            </p>
            <div className="mt-4 flex min-w-0 flex-col gap-4">
                <ProjectNameField
                    value={value.projectName}
                    onChange={(projectName) => onChange({ ...value, projectName })}
                />
                <PrimaryGoalField
                    value={value.primaryGoal}
                    onChange={(primaryGoal) => onChange({ ...value, primaryGoal })}
                />
                <FrameworkSelector
                    value={value.framework}
                    onChange={(framework) => onChange({ ...value, framework })}
                />
            </div>
        </section>
    );
}
