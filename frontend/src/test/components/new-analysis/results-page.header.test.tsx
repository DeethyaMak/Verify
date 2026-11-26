import { render, screen } from "@testing-library/react";
import { ResultsPage } from "@/components/new-analysis/results-page";
import type { AnalysisDraft } from "@/lib/analysis";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { fileReview, findings } from "../../fixtures/graph";

const noop = () => undefined;

function draftWithProjectName(projectName: string): AnalysisDraft {
    return {
        source: "files",
        files: [new File(["x"], "main.py")],
        context: { ...EMPTY_PROJECT_CONTEXT, projectName },
    };
}

/**
 * TDD tests for the FE-05D header restyle: the real ResultsPage now takes a
 * project-name-driven title, an "Analysis complete" badge, and metadata
 * derived from real finding/file counts and (when known) real timestamps,
 * matching docs/issues/Verify — Results Dashboard.png without fabricating
 * data the backend doesn't provide.
 */
describe("ResultsPage header (FE-05D restyle)", () => {
    it("uses the project name as the title when one was given", () => {
        render(
            <ResultsPage
                draft={draftWithProjectName("Authentication Service")}
                result={{ files: [fileReview("main.py")] }}
                onEditInput={noop}
                onNewAnalysis={noop}
            />
        );

        expect(screen.getByRole("heading", { name: "Authentication Service" })).toBeInTheDocument();
    });

    it("falls back to a generic title when no project name was given", () => {
        render(
            <ResultsPage
                draft={draftWithProjectName("")}
                result={{ files: [fileReview("main.py")] }}
                onEditInput={noop}
                onNewAnalysis={noop}
            />
        );

        expect(screen.getByRole("heading", { name: "Analysis Results" })).toBeInTheDocument();
    });

    it("shows an Analysis complete badge instead of the privacy badge", () => {
        render(
            <ResultsPage
                draft={draftWithProjectName("")}
                result={{ files: [fileReview("main.py")] }}
                onEditInput={noop}
                onNewAnalysis={noop}
            />
        );

        expect(screen.getByTestId("analysis-complete-badge")).toHaveTextContent("Analysis complete");
        expect(screen.queryByTestId("privacy-badge")).not.toBeInTheDocument();
    });

    it("shows the total finding and file counts from project stats when available", () => {
        render(
            <ResultsPage
                draft={draftWithProjectName("")}
                result={{
                    files: [fileReview("a.py"), fileReview("b.py")],
                    project: findings({
                        stats: {
                            total_files: 3,
                            failed_files: 0,
                            total_issues: 24,
                            issues_by_severity: {},
                            issues_by_category: {},
                        },
                    }),
                }}
                onEditInput={noop}
                onNewAnalysis={noop}
            />
        );

        expect(screen.getByText(/24 findings across 3 files/)).toBeInTheDocument();
    });

    it("falls back to counting per-file issues when there is no project-level findings data", () => {
        render(
            <ResultsPage
                draft={draftWithProjectName("")}
                result={{
                    files: [
                        fileReview("a.py", {
                            issues: [
                                {
                                    line: 1,
                                    category: "style",
                                    severity: "info",
                                    message: "m",
                                    suggestion: null,
                                    related_locations: [],
                                },
                            ],
                        }),
                        fileReview("b.py"),
                    ],
                }}
                onEditInput={noop}
                onNewAnalysis={noop}
            />
        );

        expect(screen.getByText(/1 finding across 2 files/)).toBeInTheDocument();
    });

    it("shows when the analysis completed and how long it took, when both timestamps are known", () => {
        const startedAt = new Date("2026-11-25T10:42:08");
        const completedAt = new Date("2026-11-25T10:44:00");
        render(
            <ResultsPage
                draft={draftWithProjectName("")}
                result={{ files: [fileReview("main.py")] }}
                onEditInput={noop}
                onNewAnalysis={noop}
                startedAt={startedAt}
                completedAt={completedAt}
            />
        );

        expect(screen.getByText(/completed Nov 25 at/)).toBeInTheDocument();
        expect(screen.getByText(/1m 52s/)).toBeInTheDocument();
    });

    it("does not fabricate a completion time or duration when they are not known", () => {
        render(
            <ResultsPage
                draft={draftWithProjectName("")}
                result={{ files: [fileReview("main.py")] }}
                onEditInput={noop}
                onNewAnalysis={noop}
            />
        );

        expect(screen.getByTestId("stage-subtitle")).not.toHaveTextContent(/completed/);
    });
});
