/**
 * Single step indicator used by WorkflowStepper (FE-04C).
 *
 * Only "current" and "inactive" are implemented. The status-keyed style
 * map below is structured so a future "completed" status can be added
 * without restructuring this component.
 */
export type WorkflowStepStatus = "current" | "inactive";

export interface WorkflowStepProps {
    stepNumber: number;
    label: string;
    status: WorkflowStepStatus;
}

const BADGE_STYLES: Record<WorkflowStepStatus, string> = {
    current: "flex size-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-semibold text-foreground",
    inactive: "flex size-5 shrink-0 items-center justify-center rounded-full border border-line text-[11px] font-medium text-subtle",
};

const LABEL_STYLES: Record<WorkflowStepStatus, string> = {
    current: "text-sm font-medium text-foreground",
    inactive: "text-sm font-normal text-subtle",
};

export function WorkflowStep({ stepNumber, label, status }: WorkflowStepProps) {
    const isCurrent = status === "current";

    return (
        <div
            data-testid={`workflow-step-${label.toLowerCase()}`}
            aria-current={isCurrent ? "step" : undefined}
            className="flex items-center gap-2"
        >
            <span className={BADGE_STYLES[status]}>{stepNumber}</span>
            <span className={LABEL_STYLES[status]}>{label}</span>
        </div>
    );
}
