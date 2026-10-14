import { render, screen } from "@testing-library/react";
import { ResultsPage } from "@/components/new-analysis/results-page";
import type { AnalysisDraft } from "@/lib/analysis";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { edge, fileReview, findings, graphOf, projectIssue } from "../../fixtures/graph";

const DRAFT: AnalysisDraft = {
    source: "files",
    files: [new File(["x"], "a.py"), new File(["y"], "b.py")],
    context: EMPTY_PROJECT_CONTEXT,
};
const noop = () => undefined;

describe("ResultsPage project-wide results", () => {
    it("shows project findings, the file relationships, and the per-file results in that order", () => {
        render(
            <ResultsPage
                draft={DRAFT}
                result={{
                    files: [fileReview("a.py"), fileReview("b.py")],
                    graph: graphOf(["a.py", "b.py"], [edge("a.py", "b.py")]),
                    project: findings({ issues: [projectIssue()] }),
                }}
                onEditInput={noop}
                onNewAnalysis={noop}
            />
        );

        const project = screen.getByTestId("project-findings");
        const relations = screen.getByTestId("relations-panel");
        const files = screen.getByTestId("analysis-results");
        expect(project.compareDocumentPosition(relations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(relations.compareDocumentPosition(files) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("shows only the per-file results when the backend sent no project data (pasted snippets)", () => {
        render(
            <ResultsPage
                draft={{ source: "snippet", code: "x", language: "python", context: EMPTY_PROJECT_CONTEXT }}
                result={{ files: [fileReview("Pasted snippet")] }}
                onEditInput={noop}
                onNewAnalysis={noop}
            />
        );

        expect(screen.getByTestId("analysis-results")).toBeInTheDocument();
        expect(screen.queryByTestId("project-findings")).not.toBeInTheDocument();
        expect(screen.queryByTestId("relations-panel")).not.toBeInTheDocument();
    });

    it("skips the relationships panel for unrelated files but keeps the project findings", () => {
        render(
            <ResultsPage
                draft={DRAFT}
                result={{
                    files: [fileReview("a.py"), fileReview("b.py")],
                    graph: graphOf(["a.py", "b.py"]),
                    project: findings({ summary: "Two independent scripts." }),
                }}
                onEditInput={noop}
                onNewAnalysis={noop}
            />
        );

        expect(screen.queryByTestId("relations-panel")).not.toBeInTheDocument();
        expect(screen.getByTestId("project-findings")).toHaveTextContent("Two independent scripts.");
    });
});
