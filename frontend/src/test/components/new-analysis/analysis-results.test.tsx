import { render, screen, within } from "@testing-library/react";
import { AnalysisResults } from "@/components/new-analysis/analysis-results";
import type { FileReview } from "@/lib/api";

jest.mock("@/components/fixes/fix-action", () => ({
    FixAction: ({ path, issue }: { path: string; issue: { line: number } }) => (
        <button type="button">{`fix ${path}:${issue.line}`}</button>
    ),
}));

function review(overrides: Partial<FileReview> & { path: string }): FileReview {
    return { language: "python", status: "ok", error: null, summary: "Needs work.", issues: [], ...overrides };
}

const MIXED_ISSUES = [
    { line: 9, category: "style", severity: "info", message: "Spacing.", suggestion: null },
    { line: 3, category: "logic", severity: "error", message: "Bad branch.", suggestion: "Fix it." },
    { line: 1, category: "naming", severity: "warning", message: "Vague name.", suggestion: null },
] as const;

describe("AnalysisResults", () => {
    it("shows the file and issue totals", () => {
        render(
            <AnalysisResults
                result={{
                    files: [
                        review({ path: "a.py", issues: [...MIXED_ISSUES] }),
                        review({ path: "b.py", issues: [MIXED_ISSUES[0]] }),
                    ],
                }}
            />
        );

        expect(screen.getByText("2 files · 4 issues")).toBeInTheDocument();
    });

    it("renders one section per file with its path, language, and severity counts", () => {
        render(
            <AnalysisResults
                result={{
                    files: [
                        review({ path: "src/a.py", issues: [...MIXED_ISSUES] }),
                        review({ path: "web/b.ts", language: "typescript" }),
                    ],
                }}
            />
        );

        const [first, second] = screen.getAllByTestId("file-review");
        expect(first).toHaveTextContent("src/a.py");
        expect(first).toHaveTextContent("python");
        expect(first).toHaveTextContent("1 error");
        expect(first).toHaveTextContent("1 warning");
        expect(first).toHaveTextContent("1 info");
        expect(second).toHaveTextContent("web/b.ts");
        expect(second).toHaveTextContent("No issues");
    });

    it("orders a file's issues by severity and shows the suggestion when present", () => {
        render(<AnalysisResults result={{ files: [review({ path: "a.py", issues: [...MIXED_ISSUES] })] }} />);

        const items = within(screen.getByRole("list", { name: "Issues in a.py" })).getAllByRole("listitem");
        expect(items[0]).toHaveTextContent("Bad branch.");
        expect(items[0]).toHaveTextContent("Suggestion: Fix it.");
        expect(items[1]).toHaveTextContent("Vague name.");
        expect(items[2]).toHaveTextContent("Spacing.");
        expect(items[2]).not.toHaveTextContent("Suggestion");
    });

    it("shows a failed file's error instead of findings, without hiding the other files", () => {
        render(
            <AnalysisResults
                result={{
                    files: [
                        review({ path: "notes.txt", language: null, status: "error", error: "Cannot detect language." }),
                        review({ path: "ok.py", summary: "Fine." }),
                    ],
                }}
            />
        );

        const [failed, ok] = screen.getAllByTestId("file-review");
        expect(failed).toHaveTextContent("Failed");
        expect(within(failed).getByTestId("file-error")).toHaveTextContent("Cannot detect language.");
        expect(ok).toHaveTextContent("Fine.");
    });

    it("says so when a file has no issues", () => {
        render(<AnalysisResults result={{ files: [review({ path: "a.py", summary: "Clean." })] }} />);

        expect(screen.getByText("No issues found.")).toBeInTheDocument();
        expect(screen.getByText("Clean.")).toBeInTheDocument();
    });

    it("expands small projects, and collapses larger ones except files that failed", () => {
        const small = Array.from({ length: 3 }, (_, i) => review({ path: `s${i}.py` }));
        const { unmount } = render(<AnalysisResults result={{ files: small }} />);
        expect(screen.getAllByTestId("file-review").every((el) => el.hasAttribute("open"))).toBe(true);
        unmount();

        const large = [
            ...Array.from({ length: 4 }, (_, i) => review({ path: `f${i}.py` })),
            review({ path: "broken.txt", language: null, status: "error", error: "Nope." }),
        ];
        render(<AnalysisResults result={{ files: large }} />);
        const sections = screen.getAllByTestId("file-review");
        expect(sections.slice(0, 4).some((el) => el.hasAttribute("open"))).toBe(false);
        expect(sections[4]).toHaveAttribute("open");
    });

    describe("fixes", () => {
        const result = {
            files: [
                review({ path: "a.py", issues: [MIXED_ISSUES[1]] }),
                review({ path: "b.py", status: "error", error: "The review failed." }),
            ],
        };

        it("offers a fix on each issue when the analysis belongs to a project", () => {
            render(<AnalysisResults result={{ files: [review({ path: "a.py", issues: [...MIXED_ISSUES] })] }} fixContext={{ projectId: "pr-1", analysisId: "an-1" }} />);

            expect(screen.getAllByRole("button", { name: /^fix a\.py:/ }).map((b) => b.textContent)).toEqual([
                "fix a.py:3", // errors first, then by line
                "fix a.py:1",
                "fix a.py:9",
            ]);
        });

        it("offers none for a fresh, unsaved result or for a file that failed to review", () => {
            const { rerender } = render(<AnalysisResults result={result} />);
            expect(screen.queryByRole("button", { name: /^fix / })).not.toBeInTheDocument();

            rerender(<AnalysisResults result={result} fixContext={{ projectId: "pr-1", analysisId: "an-1" }} />);
            expect(screen.getAllByRole("button", { name: /^fix / })).toHaveLength(1); // a.py's issue only
        });
    });
});
