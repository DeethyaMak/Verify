import { Check } from "lucide-react";

/**
 * Single step indicator used by WorkflowStepper (FE-04C). "completed" marks
 * a stage the user has already moved past (the status-keyed style map below
 * was structured for this addition).
 */
export type WorkflowStepStatus = "current" | "inactive" | "completed";

export interface WorkflowStepProps {
    stepNumber: number;
    label: string;
    status: WorkflowStepStatus;
}

interface WorkflowStepStyles {
    container: string;
    badge: string;
    label: string;
}

const STEP_STYLES: Record<WorkflowStepStatus, WorkflowStepStyles> = {
    current: {
        container: "flex items-center gap-2 rounded-full border border-brand/40 bg-brand/10 p-2",
        badge: "flex size-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-semibold text-foreground",
        label: "text-sm font-medium text-foreground",
    },
    completed: {
        container: "flex items-center gap-2",
        badge: "flex size-5 shrink-0 items-center justify-center rounded-full border border-brand/40 bg-brand/10 text-brand",
        label: "text-sm font-normal text-muted-foreground",
    },
    inactive: {
        container: "flex items-center gap-2",
        badge: "flex size-5 shrink-0 items-center justify-center rounded-full border border-line text-[11px] font-medium text-subtle",
        label: "text-sm font-normal text-subtle",
    },
};

export function WorkflowStep({ stepNumber, label, status }: WorkflowStepProps) {
    const isCurrent = status === "current";
    const styles = STEP_STYLES[status];

    return (
        <div
            data-testid={`workflow-step-${label.toLowerCase()}`}
            aria-current={isCurrent ? "step" : undefined}
            className={styles.container}
        >
            <span className={styles.badge}>
                {status === "completed" ? (
                    <>
                        <Check className="size-3" aria-hidden="true" />
                        <span className="sr-only">{stepNumber} (completed)</span>
                    </>
                ) : (
                    stepNumber
                )}
            </span>
            <span className={`${styles.label} sr-only sm:not-sr-only`}>{label}</span>
        </div>
    );
}
