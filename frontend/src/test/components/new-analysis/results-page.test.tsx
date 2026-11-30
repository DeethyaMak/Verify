import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsPage } from "@/components/new-analysis/results-page";
import type { AnalysisDraft } from "@/lib/analysis";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";

const DRAFT: AnalysisDraft = { source: "files", files: [new File(["x"], "main.py")], context: EMPTY_PROJECT_CONTEXT };
const RESULT = {
    files: [{ path: "main.py", language: "python", status: "ok" as const, error: null, summary: "All good.", issues: [] }],
};

describe("ResultsPage", () => {
    it("shows Results as the current step with earlier steps completed", () => {
        render(<ResultsPage draft={DRAFT} result={RESULT} onEditInput={jest.fn()} onNewAnalysis={jest.fn()} />);

        expect(screen.getByTestId("workflow-step-results")).toHaveAttribute("aria-current", "step");
        expect(screen.getByTestId("workflow-step-input")).toHaveTextContent("(completed)");
        expect(screen.getByTestId("workflow-step-analysis")).toHaveTextContent("(completed)");
    });

    it("shows what was analyzed and the results", () => {
        render(<ResultsPage draft={DRAFT} result={RESULT} onEditInput={jest.fn()} onNewAnalysis={jest.fn()} />);

        expect(screen.getByTestId("stage-subtitle")).toHaveTextContent(/0 findings across 1 file/);
        expect(screen.getByText("All good.")).toBeInTheDocument();
    });

    it("offers a new analysis and editing the input", async () => {
        const onEditInput = jest.fn();
        const onNewAnalysis = jest.fn();
        render(<ResultsPage draft={DRAFT} result={RESULT} onEditInput={onEditInput} onNewAnalysis={onNewAnalysis} />);

        await userEvent.click(screen.getByRole("button", { name: "New analysis" }));
        await userEvent.click(screen.getByRole("button", { name: "Edit input" }));

        expect(onNewAnalysis).toHaveBeenCalledTimes(1);
        expect(onEditInput).toHaveBeenCalledTimes(1);
    });

    it("says which documents the analysis was judged against, only when there were some", () => {
        const reference = { documents: [{ id: "d1", name: "Team standards", kind: "standards" as const, chars_used: 9, chars_total: 9 }], truncated: false };
        const { rerender } = render(<ResultsPage draft={DRAFT} result={RESULT} onEditInput={jest.fn()} onNewAnalysis={jest.fn()} />);
        expect(screen.queryByTestId("reference-notice")).not.toBeInTheDocument();

        rerender(<ResultsPage draft={DRAFT} result={{ ...RESULT, reference }} onEditInput={jest.fn()} onNewAnalysis={jest.fn()} />);

        expect(screen.getByTestId("reference-notice")).toHaveTextContent("Team standards");
    });
});

