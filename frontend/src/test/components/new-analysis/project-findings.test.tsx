import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProjectFindingsPanel } from "@/components/new-analysis/project-findings";
import { jumpToFile } from "@/lib/file-anchor";
import { findings, projectIssue } from "../../fixtures/graph";

jest.mock("@/lib/file-anchor", () => ({ ...jest.requireActual("@/lib/file-anchor"), jumpToFile: jest.fn() }));

describe("ProjectFindingsPanel", () => {
    it("renders nothing without project findings", () => {
        expect(render(<ProjectFindingsPanel project={null} />).container).toBeEmptyDOMElement();
        expect(render(<ProjectFindingsPanel project={undefined} />).container).toBeEmptyDOMElement();
    });

    it("renders nothing for a lone file with nothing to report", () => {
        const lone = findings({ stats: { ...findings().stats, total_files: 1 } });

        expect(render(<ProjectFindingsPanel project={lone} />).container).toBeEmptyDOMElement();
    });

    it("shows totals with a chip for each severity that occurs, and the failed-file count", () => {
        render(
            <ProjectFindingsPanel
                project={findings({
                    stats: {
                        total_files: 3,
                        failed_files: 1,
                        total_issues: 6,
                        issues_by_severity: { error: 2, warning: 0, info: 4 },
                        issues_by_category: {},
                    },
                })}
            />
        );

        const panel = screen.getByTestId("project-findings");
        expect(panel).toHaveTextContent("3 files · 6 issues in total");
        expect(panel).toHaveTextContent("2 error");
        expect(panel).toHaveTextContent("4 info");
        expect(panel).not.toHaveTextContent("warning");
        expect(panel).toHaveTextContent("1 could not be reviewed");
    });

    it("shows the model's summary and says so when there are no cross-file issues", () => {
        render(<ProjectFindingsPanel project={findings({ summary: "Coherent overall." })} />);

        expect(screen.getByText("Coherent overall.")).toBeInTheDocument();
        expect(screen.getByText("No cross-file issues found.")).toBeInTheDocument();
    });

    it("lists issues most severe first, labelled static or model, with suggestions", () => {
        render(
            <ProjectFindingsPanel
                project={findings({
                    issues: [
                        projectIssue({ severity: "info", message: "Minor duplication." }),
                        projectIssue({
                            severity: "error",
                            category: "consistency",
                            origin: "llm",
                            message: "Mixed error handling.",
                            suggestion: "Pick one style.",
                        }),
                    ],
                })}
            />
        );

        const [first, second] = screen.getAllByTestId("project-issue");
        expect(first).toHaveTextContent("Mixed error handling.");
        expect(first).toHaveTextContent("consistency");
        expect(first).toHaveTextContent("Model");
        expect(first).toHaveTextContent("Suggestion: Pick one style.");
        expect(second).toHaveTextContent("Static check");
        expect(second).not.toHaveTextContent("Suggestion");
    });

    it("links each involved file to its results", async () => {
        render(<ProjectFindingsPanel project={findings({ issues: [projectIssue({ files: ["src/a.py", "src/b.py"] })] })} />);

        await userEvent.click(within(screen.getByTestId("project-issue")).getByRole("button", { name: "src/b.py" }));

        expect(jumpToFile).toHaveBeenCalledWith("src/b.py");
    });
});
