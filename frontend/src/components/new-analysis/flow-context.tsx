import { Sparkles } from "lucide-react";
import { WorkflowStepper, type WorkflowStepId } from "@/components/new-analysis/workflow-stepper";

/**
 * Top row of the New Analysis page header area (FE-04C): an
 * "AI-assisted code audit" eyebrow on the left and the WorkflowStepper
 * on the right, per .github/skills/SKILL.md's PageContainer structure.
 */
export interface FlowContextProps {
    currentStep: WorkflowStepId;
}

export function FlowContext({ currentStep }: FlowContextProps) {
    return (
        <div data-testid="flow-context" className="flex flex-wrap items-center justify-between gap-3 sm:gap-6">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-subtle">
                <Sparkles className="size-4 text-brand" aria-hidden="true" />
                AI-assisted code audit
            </div>
            <WorkflowStepper currentStep={currentStep} />
        </div>
    );
}
