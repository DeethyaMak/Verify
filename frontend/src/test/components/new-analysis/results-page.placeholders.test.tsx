import { render, screen } from "@testing-library/react";
import { ResultsPage } from "@/components/new-analysis/results-page";
import type { AnalysisDraft } from "@/lib/analysis";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { fileReview, findings, projectIssue } from "../../fixtures/graph";

const DRAFT: AnalysisDraft = {
    source: "files",
    files: [new File(["x"], "a.py")],
    context: EMPTY_PROJECT_CONTEXT,
};
const noop = () => undefined;

/**
 * FE-05D Subtask 5: the new static placeholder panels render alongside the
 * real findings panels without replacing or hiding them.
 */
describe("ResultsPage placeholder panels (FE-05D)", () => {
    it("renders Verification status and Categories beside the real project findings", () => {
        render(
            <ResultsPage
                draft={DRAFT}
                result={{ files: [fileReview("a.py")], project: findings({ issues: [projectIssue()] }) }}
                onEditInput={noop}
                onNewAnalysis={noop}
            />
        );

        expect(screen.getByRole("heading", { name: "Verification status" })).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Categories" })).toBeInTheDocument();
        expect(screen.getByTestId("project-findings")).toBeInTheDocument();
    });
});
