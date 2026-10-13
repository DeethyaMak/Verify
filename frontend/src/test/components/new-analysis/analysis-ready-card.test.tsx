import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { AnalysisReadyCard } from "@/components/new-analysis/analysis-ready-card";

/**
 * TDD tests for AnalysisReadyCard (FE-04A, subtask 3).
 * Built as a layout placeholder preserving the approved card footprint —
 * no real readiness logic, status, or CTA behavior yet (see FE-04A Scope
 * Clarifications).
 * Written before implementation — expected to fail (red) until
 * analysis-ready-card.tsx exists.
 */
describe("AnalysisReadyCard", () => {
    it("given the component, when rendered, then it renders its placeholder container", () => {
        render(<AnalysisReadyCard />);

        expect(screen.getByTestId("analysis-ready-card")).toBeInTheDocument();
    });
});

describe("AnalysisReadyCard actions", () => {
    it("disables the CTA until the input is ready", () => {
        render(<AnalysisReadyCard />);

        expect(screen.getByRole("button", { name: "Analyze code" })).toBeDisabled();
        expect(screen.getByText("Add a file or paste code to begin")).toBeInTheDocument();
    });

    it("calls onAnalyze when ready and the CTA is clicked", async () => {
        const onAnalyze = jest.fn();
        render(<AnalysisReadyCard isReady onAnalyze={onAnalyze} />);

        await userEvent.click(screen.getByRole("button", { name: "Analyze code" }));

        expect(onAnalyze).toHaveBeenCalledTimes(1);
    });

    it("shows a busy, disabled CTA while analyzing", () => {
        render(<AnalysisReadyCard isReady isLoading />);

        expect(screen.getByRole("button", { name: "Analyzing…" })).toBeDisabled();
    });
});
