import { render, screen } from "@testing-library/react";
import { AnalysisStageList } from "@/components/new-analysis/analysis-stage-list";
import type { AnalysisStage } from "@/components/new-analysis/analysis-stage";

/**
 * TDD tests for FE-05B subtask 3 (AnalysisStageList). Written before
 * implementation — expected to fail (red) until analysis-stage-list.tsx
 * exists.
 */
const SIX_STAGES: AnalysisStage[] = [
    { id: "parsing", name: "Parsing & indexing", status: "completed", duration: "12.4s" },
    { id: "static-analysis", name: "Static analysis", status: "completed", duration: "28.1s" },
    { id: "security-review", name: "Security review", status: "running" },
    { id: "complexity", name: "Complexity & maintainability", status: "queued" },
    { id: "standards", name: "Standards & best practices", status: "pending" },
    { id: "preparing-findings", name: "Preparing findings", status: "pending" },
];

describe("AnalysisStageList", () => {
    it("given the six supplied stages, when rendered, then all six render in the supplied order", () => {
        render(<AnalysisStageList stages={SIX_STAGES} />);

        const rows = screen.getAllByTestId("analysis-stage-row");
        expect(rows).toHaveLength(6);
        expect(rows.map((row) => row.textContent)).toEqual([
            expect.stringContaining("Parsing & indexing"),
            expect.stringContaining("Static analysis"),
            expect.stringContaining("Security review"),
            expect.stringContaining("Complexity & maintainability"),
            expect.stringContaining("Standards & best practices"),
            expect.stringContaining("Preparing findings"),
        ]);
    });

    it("given stages in a different order, when rendered, then the list preserves whatever order it is given rather than re-sorting", () => {
        const reordered = [...SIX_STAGES].reverse();
        render(<AnalysisStageList stages={reordered} />);

        const rows = screen.getAllByTestId("analysis-stage-row");
        expect(rows[0]).toHaveTextContent("Preparing findings");
        expect(rows[5]).toHaveTextContent("Parsing & indexing");
    });

    it("given an empty stage list, when rendered, then it renders no rows without throwing", () => {
        render(<AnalysisStageList stages={[]} />);

        expect(screen.queryAllByTestId("analysis-stage-row")).toHaveLength(0);
    });

    it("given the list, when rendered, then it exposes an ordered list container", () => {
        render(<AnalysisStageList stages={SIX_STAGES} />);

        expect(screen.getByTestId("analysis-stage-list").tagName).toBe("OL");
    });
});
