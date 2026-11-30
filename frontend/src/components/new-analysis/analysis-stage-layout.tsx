import type { ReactNode } from "react";
import { FlowContext } from "@/components/new-analysis/flow-context";
import { PrivacyBadge } from "@/components/new-analysis/privacy-badge";
import type { WorkflowStepId } from "@/components/new-analysis/workflow-stepper";

export interface AnalysisStageLayoutProps {
    currentStep: Exclude<WorkflowStepId, "input">;
    title: string;
    subtitle: string;
    /**
     * Header badge, defaulting to PrivacyBadge. The Analysis stage overrides
     * this with AnalysisStatusBadge (FE-05A Scope Decision 5) instead of
     * showing PrivacyBadge while an analysis is running.
     */
    badge?: ReactNode;
    /** Header actions (e.g. the Results stage's Export report / New analysis buttons, FE-05D), rendered to the right of the title block. */
    actions?: ReactNode;
    children: ReactNode;
}

/**
 * Shared page frame for the Analysis and Results stages: FlowContext with the
 * active step, then the same title/subtitle/badge header used on the Input
 * stage, then the stage content.
 */
export function AnalysisStageLayout({
    currentStep,
    title,
    subtitle,
    badge = <PrivacyBadge />,
    actions,
    children,
}: AnalysisStageLayoutProps) {
    return (
        <div data-testid={`${currentStep}-page`} className="flex flex-col gap-6 px-6 py-8">
            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
                <FlowContext currentStep={currentStep} />
                <header className="flex flex-wrap items-start justify-between gap-6">
                    <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-3">
                            <h1 className="font-sans text-[30px] font-normal leading-tight text-foreground">
                                {title}
                            </h1>
                            {badge}
                        </div>
                        <p data-testid="stage-subtitle" className="font-sans text-sm font-normal text-subtle">
                            {subtitle}
                        </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div>
                </header>
                {children}
            </div>
        </div>
    );
}
