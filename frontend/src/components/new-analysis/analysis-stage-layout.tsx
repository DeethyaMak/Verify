import type { ReactNode } from "react";
import { FlowContext } from "@/components/new-analysis/flow-context";
import { PrivacyBadge } from "@/components/new-analysis/privacy-badge";
import type { WorkflowStepId } from "@/components/new-analysis/workflow-stepper";

export interface AnalysisStageLayoutProps {
    currentStep: Exclude<WorkflowStepId, "input">;
    title: string;
    subtitle: string;
    children: ReactNode;
}

/**
 * Shared page frame for the Analysis and Results stages: FlowContext with the
 * active step, then the same title/subtitle/privacy header used on the Input
 * stage, then the stage content.
 */
export function AnalysisStageLayout({ currentStep, title, subtitle, children }: AnalysisStageLayoutProps) {
    return (
        <div data-testid={`${currentStep}-page`} className="flex flex-col gap-6 px-6 py-8">
            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
                <FlowContext currentStep={currentStep} />
                <header className="flex items-end justify-between gap-6">
                    <div className="flex flex-col gap-2">
                        <h1 className="font-sans text-[30px] font-normal leading-tight text-foreground">
                            {title}
                        </h1>
                        <p className="font-sans text-sm font-normal text-subtle">{subtitle}</p>
                    </div>
                    <PrivacyBadge />
                </header>
                {children}
            </div>
        </div>
    );
}
