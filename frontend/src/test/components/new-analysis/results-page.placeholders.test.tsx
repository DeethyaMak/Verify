import { render, screen, within } from "@testing-library/react";
import { ResultsPage } from "@/components/new-analysis/results-page";
import type { AnalysisDraft, AnalysisResult } from "@/lib/analysis";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { fileReview, findings, projectIssue } from "../../fixtures/graph";

const DRAFT: AnalysisDraft = {
    source: "files",
    files: [new File(["x"], "a.py")],
    context: EMPTY_PROJECT_CONTEXT,
};
const noop = () => undefined;

const ISSUE = { line: 2, category: "best_practice", severity: "error" as const, message: "Broken.", suggestion: null };

function show(result: AnalysisResult) {
    render(<ResultsPage draft={DRAFT} result={result} onEditInput={noop} onNewAnalysis={noop} />);
}

/** The Verification status and Categories panels (FE-05D layout) beside the findings, with the backend's data. */
describe("ResultsPage verification and categories", () => {
    it("shows the result's totals beside the findings, and each finding's status", () => {
        show({
            files: [fileReview("a.py", { issues: [{ ...ISSUE, verificationStatus: "unverified" }] })],
            project: findings({ issues: [projectIssue({ verificationStatus: "verified" })] }),
            verificationCounts: { verified: 1, review: 0, unverified: 1 },
            issuesByCategory: { best_practice: 1, duplication: 1, security: 0 },
        });

        const verification = within(screen.getByTestId("verification-status-panel"));
        expect(within(verification.getByTestId("verification-count-verified")).getByText("1")).toBeInTheDocument();
        const categories = within(screen.getByTestId("categories-panel"));
        expect(categories.getByText("2 total")).toBeInTheDocument();
        expect(categories.getByText("Best Practice")).toBeInTheDocument();

        expect(within(screen.getByTestId("project-issue")).getByTestId("verification-chip")).toHaveTextContent("Verified");
        expect(within(screen.getByTestId("file-review")).getByTestId("verification-chip")).toHaveTextContent("Unverified");
    });

    it("does not guess a status or totals for a result that has none", () => {
        show({ files: [fileReview("a.py", { issues: [ISSUE] })] });

        expect(screen.queryByTestId("verification-chip")).not.toBeInTheDocument();
        expect(screen.getByText(/Verification status isn't available/)).toBeInTheDocument();
        expect(screen.getByText(/Category totals aren't available/)).toBeInTheDocument();
    });
});
