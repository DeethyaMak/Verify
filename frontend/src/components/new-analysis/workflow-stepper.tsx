import { WorkflowStep, type WorkflowStepStatus } from "@/components/new-analysis/workflow-step";

/**
 * Reusable 3-step workflow indicator (FE-04C): Input → Analysis → Results.
 * `currentStep` selects which step is visually/semantically current so
 * this component can be reused by future Analysis/Results pages.
 *
 * Connector lines are static solid lines for this ticket; progress-based
 * connector styling is out of scope (see FE-04C Clarifications).
 */
export type WorkflowStepId = "input" | "analysis" | "results";

export interface WorkflowStepperProps {
    currentStep: WorkflowStepId;
}

const STEPS: Array<{ id: WorkflowStepId; label: string }> = [
    { id: "input", label: "Input" },
    { id: "analysis", label: "Analysis" },
    { id: "results", label: "Results" },
];

export function WorkflowStepper({ currentStep }: WorkflowStepperProps) {
    const currentIndex = STEPS.findIndex((step) => step.id === currentStep);

    return (
        <ol data-testid="workflow-stepper" className="flex flex-wrap items-center gap-3">
            {STEPS.map((step, index) => {
                const status: WorkflowStepStatus =
                    index === currentIndex ? "current" : index < currentIndex ? "completed" : "inactive";

                return (
                    <li key={step.id} className="flex items-center gap-3">
                        <WorkflowStep stepNumber={index + 1} label={step.label} status={status} />
                        {index < STEPS.length - 1 ? (
                            <span
                                aria-hidden="true"
                                data-testid="workflow-step-connector"
                                className="h-px w-6 border-t border-line"
                            />
                        ) : null}
                    </li>
                );
            })}
        </ol>
    );
}
