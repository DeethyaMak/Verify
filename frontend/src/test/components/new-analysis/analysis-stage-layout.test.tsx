import { render, screen } from "@testing-library/react";
import { AnalysisStageLayout } from "@/components/new-analysis/analysis-stage-layout";

/**
 * TDD tests for AnalysisStageLayout's badge override (FE-05A, subtask 1).
 * Written before implementation — expected to fail (red) until
 * analysis-stage-layout.tsx accepts a `badge` prop.
 *
 * FE-05A Scope Decision 5: the Analysis stage must not render PrivacyBadge;
 * it renders AnalysisStatusBadge instead. AnalysisStageLayout is shared with
 * the Results stage, so the override must be opt-in via a prop rather than
 * changing the default for every stage.
 */
describe("AnalysisStageLayout badge override", () => {
    it("given no badge prop, when rendered, then it defaults to PrivacyBadge", () => {
        render(
            <AnalysisStageLayout currentStep="results" title="Title" subtitle="Subtitle">
                <div>Content</div>
            </AnalysisStageLayout>
        );

        expect(screen.getByTestId("privacy-badge")).toBeInTheDocument();
    });

    it("given a badge prop, when rendered, then it renders the given badge instead of PrivacyBadge", () => {
        render(
            <AnalysisStageLayout
                currentStep="analysis"
                title="Title"
                subtitle="Subtitle"
                badge={<div data-testid="custom-badge">Custom</div>}
            >
                <div>Content</div>
            </AnalysisStageLayout>
        );

        expect(screen.getByTestId("custom-badge")).toBeInTheDocument();
        expect(screen.queryByTestId("privacy-badge")).not.toBeInTheDocument();
    });
});
