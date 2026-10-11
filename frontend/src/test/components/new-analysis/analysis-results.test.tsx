import { render, screen, within } from "@testing-library/react";
import { AnalysisResults } from "@/components/new-analysis/analysis-results";
import type { ReviewResult } from "@/lib/api";

const RESULT: ReviewResult = {
    summary: "Needs work.",
    issues: [
        { line: 9, category: "style", severity: "info", message: "Spacing.", suggestion: null },
        { line: 3, category: "logic", severity: "error", message: "Bad branch.", suggestion: "Fix it." },
        { line: 1, category: "naming", severity: "warning", message: "Vague name.", suggestion: null },
    ],
};

describe("AnalysisResults", () => {
    it("shows the summary and issue count", () => {
        render(<AnalysisResults result={RESULT} />);

        expect(screen.getByText("Needs work.")).toBeInTheDocument();
        expect(screen.getByText("3 issues")).toBeInTheDocument();
    });

    it("orders issues by severity and shows the suggestion when present", () => {
        render(<AnalysisResults result={RESULT} />);

        const items = within(screen.getByRole("list", { name: "Issues" })).getAllByRole("listitem");
        expect(items[0]).toHaveTextContent("Bad branch.");
        expect(items[0]).toHaveTextContent("Suggestion: Fix it.");
        expect(items[1]).toHaveTextContent("Vague name.");
        expect(items[2]).toHaveTextContent("Spacing.");
        expect(items[2]).not.toHaveTextContent("Suggestion");
    });

    it("says so when there are no issues", () => {
        render(<AnalysisResults result={{ issues: [], summary: "Clean." }} />);

        expect(screen.getByText("No issues found.")).toBeInTheDocument();
    });
});
