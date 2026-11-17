import { render, screen } from "@testing-library/react";
import { AnalysisProgressBar } from "@/components/new-analysis/analysis-progress-bar";

/**
 * TDD tests for FE-05B subtask 4 (AnalysisProgressBar). Written before
 * implementation — expected to fail (red) until analysis-progress-bar.tsx
 * exists. `progressPercent` is a caller-supplied prop (FE-05B
 * Clarification 2) — this component never derives it from stage data.
 */
describe("AnalysisProgressBar", () => {
    it("given a progressPercent of 64, when rendered, then it exposes accessible progress semantics", () => {
        render(<AnalysisProgressBar progressPercent={64} />);

        const bar = screen.getByRole("progressbar");
        expect(bar).toHaveAttribute("aria-valuenow", "64");
        expect(bar).toHaveAttribute("aria-valuemin", "0");
        expect(bar).toHaveAttribute("aria-valuemax", "100");
    });

    it("given a progressPercent of 64, when rendered, then the filled portion's width reflects the percentage", () => {
        render(<AnalysisProgressBar progressPercent={64} />);

        const fill = screen.getByTestId("analysis-progress-bar-fill");
        expect(fill).toHaveStyle({ width: "64%" });
    });

    it("given a progressPercent above 100, when rendered, then it clamps to 100 rather than overflowing the bar", () => {
        render(<AnalysisProgressBar progressPercent={140} />);

        expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
        expect(screen.getByTestId("analysis-progress-bar-fill")).toHaveStyle({ width: "100%" });
    });

    it("given a negative progressPercent, when rendered, then it clamps to 0 rather than breaking layout", () => {
        render(<AnalysisProgressBar progressPercent={-10} />);

        expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
        expect(screen.getByTestId("analysis-progress-bar-fill")).toHaveStyle({ width: "0%" });
    });
});
