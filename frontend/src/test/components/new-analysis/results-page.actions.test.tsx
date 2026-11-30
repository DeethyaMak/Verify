import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsPage } from "@/components/new-analysis/results-page";
import type { AnalysisDraft } from "@/lib/analysis";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { fileReview } from "../../fixtures/graph";

const noop = () => undefined;

const draft: AnalysisDraft = {
    source: "files",
    files: [new File(["x"], "main.py")],
    context: { ...EMPTY_PROJECT_CONTEXT, projectName: "Authentication Service" },
};

/**
 * TDD tests for FE-05D Subtask 2: the header actions (Export report, New
 * analysis) restyled and moved into the header to match
 * docs/issues/Verify — Results Dashboard.png. Export report is
 * presentation-only (no real report is generated in this ticket); New
 * analysis keeps its existing onNewAnalysis wiring.
 */
describe("ResultsPage header actions (FE-05D restyle)", () => {
    it("renders an Export report action that invokes the supplied callback", async () => {
        const user = userEvent.setup();
        const onExport = jest.fn();
        render(
            <ResultsPage
                draft={draft}
                result={{ files: [fileReview("main.py")] }}
                onEditInput={noop}
                onNewAnalysis={noop}
                onExport={onExport}
            />
        );

        await user.click(screen.getByRole("button", { name: "Export report" }));

        expect(onExport).toHaveBeenCalledTimes(1);
    });

    it("does not fail when no onExport callback is supplied", async () => {
        const user = userEvent.setup();
        render(
            <ResultsPage draft={draft} result={{ files: [fileReview("main.py")] }} onEditInput={noop} onNewAnalysis={noop} />
        );

        await expect(user.click(screen.getByRole("button", { name: "Export report" }))).resolves.not.toThrow();
    });

    it("is keyboard accessible", async () => {
        const user = userEvent.setup();
        const onExport = jest.fn();
        const onNewAnalysis = jest.fn();
        render(
            <ResultsPage
                draft={draft}
                result={{ files: [fileReview("main.py")] }}
                onEditInput={noop}
                onNewAnalysis={onNewAnalysis}
                onExport={onExport}
            />
        );

        await user.tab();
        expect(screen.getByRole("button", { name: "Export report" })).toHaveFocus();
        await user.keyboard("{Enter}");
        expect(onExport).toHaveBeenCalledTimes(1);

        await user.tab();
        expect(screen.getByRole("button", { name: "New analysis" })).toHaveFocus();
        await user.keyboard("{Enter}");
        expect(onNewAnalysis).toHaveBeenCalledTimes(1);
    });

    it("still invokes the existing onNewAnalysis callback", async () => {
        const user = userEvent.setup();
        const onNewAnalysis = jest.fn();
        render(
            <ResultsPage
                draft={draft}
                result={{ files: [fileReview("main.py")] }}
                onEditInput={noop}
                onNewAnalysis={onNewAnalysis}
            />
        );

        await user.click(screen.getByRole("button", { name: "New analysis" }));

        expect(onNewAnalysis).toHaveBeenCalledTimes(1);
    });
});
