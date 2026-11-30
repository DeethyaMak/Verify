import { render, screen } from "@testing-library/react";
import { AnalysisProgressCard } from "@/components/new-analysis/analysis-progress-card";
import type { AnalysisStage } from "@/components/new-analysis/analysis-stage";

/**
 * TDD tests for FE-05B subtask 5 (AnalysisProgressCard). Written before
 * implementation — expected to fail (red) until analysis-progress-card.tsx
 * exists. `progressPercent` is caller-supplied (Clarification 2); "stages
 * underway" is derived from the stage array as a simple UI summary
 * (Clarification 3).
 */
const SIX_STAGES: AnalysisStage[] = [
    { id: "parsing", name: "Parsing & indexing", status: "completed", duration: "12.4s" },
    { id: "static-analysis", name: "Static analysis", status: "completed", duration: "28.1s" },
    { id: "security-review", name: "Security review", status: "running" },
    { id: "complexity", name: "Complexity & maintainability", status: "queued" },
    { id: "standards", name: "Standards & best practices", status: "pending" },
    { id: "preparing-findings", name: "Preparing findings", status: "pending" },
];

describe("AnalysisProgressCard", () => {
    it("given a label, progressPercent, and the six stages, when rendered, then it shows the label and percentage", () => {
        render(<AnalysisProgressCard label="Deep analysis" progressPercent={64} stages={SIX_STAGES} />);

        expect(screen.getByTestId("analysis-progress-card")).toHaveTextContent("Deep analysis");
        expect(screen.getByTestId("analysis-progress-card")).toHaveTextContent("64%");
    });

    it("given 2 completed, 1 running, 1 queued, and 2 pending stages, when rendered, then it shows 4 of 6 stages underway", () => {
        render(<AnalysisProgressCard label="Deep analysis" progressPercent={64} stages={SIX_STAGES} />);

        expect(screen.getByTestId("analysis-progress-card")).toHaveTextContent("4 of 6 stages underway");
    });

    it("given all pending stages, when rendered, then it shows 0 of N stages underway", () => {
        const allPending = SIX_STAGES.map((stage) => ({ ...stage, status: "pending" as const, duration: undefined }));
        render(<AnalysisProgressCard label="Deep analysis" progressPercent={0} stages={allPending} />);

        expect(screen.getByTestId("analysis-progress-card")).toHaveTextContent("0 of 6 stages underway");
    });

    it("given the progressPercent prop, when rendered, then the progress bar reflects that exact value rather than deriving its own", () => {
        render(<AnalysisProgressCard label="Deep analysis" progressPercent={64} stages={SIX_STAGES} />);

        expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "64");
    });

    it("given the six stages, when rendered, then they render in order via the stage list", () => {
        render(<AnalysisProgressCard label="Deep analysis" progressPercent={64} stages={SIX_STAGES} />);

        const rows = screen.getAllByTestId("analysis-stage-row");
        expect(rows).toHaveLength(6);
        expect(rows[0]).toHaveTextContent("Parsing & indexing");
        expect(rows[5]).toHaveTextContent("Preparing findings");
    });

    it("given the rendered stages, when inspected, then completed, running, queued, and pending remain visually distinct", () => {
        render(<AnalysisProgressCard label="Deep analysis" progressPercent={64} stages={SIX_STAGES} />);

        const rows = screen.getAllByTestId("analysis-stage-row");
        const statuses = rows.map((row) => row.getAttribute("data-status"));
        expect(statuses).toEqual(["completed", "completed", "running", "queued", "pending", "pending"]);
        expect(new Set(statuses).size).toBe(4);
    });
});
