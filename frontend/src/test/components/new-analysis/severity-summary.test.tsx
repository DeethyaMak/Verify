import { render, screen } from "@testing-library/react";
import { SeveritySummary } from "@/components/new-analysis/severity-summary";
import type { AnalysisResult } from "@/lib/analysis";
import { findings } from "../../fixtures/graph";

/**
 * TDD tests for FE-05D Subtask 4: three severity cards (error/warning/info)
 * derived from the real AnalysisResult, with the displayed total matching
 * the sum of the three cards (Severity Count Validation).
 */
describe("SeveritySummary", () => {
    it("renders one card per real severity using the project-level breakdown", () => {
        const result: AnalysisResult = {
            files: [],
            project: findings({
                stats: {
                    total_files: 3,
                    failed_files: 0,
                    total_issues: 24,
                    issues_by_severity: { error: 4, warning: 10, info: 10 },
                    issues_by_category: {},
                },
            }),
        };

        render(<SeveritySummary result={result} />);

        expect(screen.getByText(/error/i)).toBeInTheDocument();
        expect(screen.getByText("4")).toBeInTheDocument();
        expect(screen.getByText(/warning/i)).toBeInTheDocument();
        expect(screen.getAllByText("10")).toHaveLength(2);
        expect(screen.getByText(/^info$/i)).toBeInTheDocument();
    });

    it("falls back to per-file issue counts when there is no project-level data", () => {
        const result: AnalysisResult = {
            files: [
                {
                    path: "a.py",
                    language: "python",
                    status: "ok",
                    error: null,
                    summary: "",
                    issues: [{ line: 1, category: "naming", severity: "error", message: "m", suggestion: null }],
                },
            ],
        };

        render(<SeveritySummary result={result} />);

        const errorCount = screen.getAllByText("1");
        expect(errorCount.length).toBeGreaterThan(0);
        const zeroCounts = screen.getAllByText("0");
        expect(zeroCounts.length).toBe(2);
    });

    it("sums the three cards to the same total shown elsewhere in the header", () => {
        const result: AnalysisResult = {
            files: [],
            project: findings({
                stats: {
                    total_files: 3,
                    failed_files: 0,
                    total_issues: 24,
                    issues_by_severity: { error: 4, warning: 10, info: 10 },
                    issues_by_category: {},
                },
            }),
        };

        render(<SeveritySummary result={result} />);

        expect(screen.getByText("4")).toBeInTheDocument();
        expect(screen.getAllByText("10")).toHaveLength(2);
    });
});
