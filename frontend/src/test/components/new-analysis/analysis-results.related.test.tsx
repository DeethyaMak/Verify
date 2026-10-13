import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AnalysisResults } from "@/components/new-analysis/analysis-results";
import { fileAnchorId, jumpToFile } from "@/lib/file-anchor";
import { fileReview } from "../../fixtures/graph";

jest.mock("@/lib/file-anchor", () => ({ ...jest.requireActual("@/lib/file-anchor"), jumpToFile: jest.fn() }));

const ISSUE = {
    line: 4,
    category: "logic",
    severity: "error" as const,
    message: "Ignores that safe_div can return None.",
    suggestion: null,
    related_locations: [{ file: "pkg/calc.py", line: 1 }, { file: "pkg/other.py", line: null }],
};

describe("AnalysisResults cross-file details", () => {
    it("gives every file section an id other parts of the page can link to", () => {
        render(<AnalysisResults result={{ files: [fileReview("pkg/a.py"), fileReview("pkg/b.py")] }} />);

        const ids = screen.getAllByTestId("file-review").map((section) => section.id);
        expect(ids).toEqual([fileAnchorId("pkg/a.py"), fileAnchorId("pkg/b.py")]);
    });

    it("shows which files a file imports and is imported by, as links", async () => {
        const related = [
            { path: "pkg/calc.py", direction: "imports" as const, names: ["safe_div"] },
            { path: "pkg/helpers.py", direction: "imported_by" as const, names: ["percent"] },
        ];
        render(<AnalysisResults result={{ files: [fileReview("pkg/report.py", { related })] }} />);

        const row = screen.getByTestId("file-related");
        expect(row).toHaveTextContent("imports pkg/calc.py");
        expect(row).toHaveTextContent("imported by pkg/helpers.py");

        await userEvent.click(within(row).getByRole("button", { name: "pkg/calc.py" }));
        expect(jumpToFile).toHaveBeenCalledWith("pkg/calc.py");
    });

    it("shows no related row for a file without neighbours", () => {
        render(<AnalysisResults result={{ files: [fileReview("a.py"), fileReview("b.py", { related: [] })] }} />);

        expect(screen.queryByTestId("file-related")).not.toBeInTheDocument();
    });

    it("shows the other files an issue involves, with line numbers when known, and links them", async () => {
        render(<AnalysisResults result={{ files: [fileReview("pkg/report.py", { issues: [ISSUE] })] }} />);

        expect(screen.getByRole("button", { name: "pkg/calc.py:1" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "pkg/other.py" })).toBeInTheDocument();  // no line -> no ":null"
        await userEvent.click(screen.getByRole("button", { name: "pkg/calc.py:1" }));
        expect(jumpToFile).toHaveBeenCalledWith("pkg/calc.py");
    });

    it("leaves ordinary issues exactly as they were", () => {
        const plain = { ...ISSUE, related_locations: undefined };
        render(<AnalysisResults result={{ files: [fileReview("a.py", { issues: [plain] })] }} />);

        expect(screen.queryByText("Also involves:")).not.toBeInTheDocument();
    });
});
