import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AnalysisProgressLayout } from "@/components/new-analysis/analysis-progress-layout";

/**
 * TDD tests for AnalysisProgressLayout (FE-05A, subtask 1).
 * Written before implementation — expected to fail (red) until
 * analysis-progress-layout.tsx exists.
 *
 * Per FE-05A Scope Decisions: no fake stage-by-stage progress/%, Live
 * Signals renders only when real data is supplied (otherwise omitted), and
 * Cancel Analysis calls the existing onCancel — no confirmation dialog.
 */
describe("AnalysisProgressLayout", () => {
    it("given the layout, when rendered, then it shows the Analysis Progress section containing the given progress content", () => {
        render(
            <AnalysisProgressLayout
                progress={<div>Progress content</div>}
                analysisContext={<div>Context content</div>}
                onCancel={jest.fn()}
            />
        );

        expect(screen.getByRole("heading", { name: "Analysis Progress" })).toBeInTheDocument();
        expect(screen.getByText("Progress content")).toBeInTheDocument();
    });

    it("given no liveSignals prop, when rendered, then the Live signals card is omitted", () => {
        render(
            <AnalysisProgressLayout
                progress={<div>Progress content</div>}
                analysisContext={<div>Context content</div>}
                onCancel={jest.fn()}
            />
        );

        expect(screen.queryByRole("heading", { name: /live signals/i })).not.toBeInTheDocument();
    });

    it("given a liveSignals prop, when rendered, then the Live signals card shows it", () => {
        render(
            <AnalysisProgressLayout
                progress={<div>Progress content</div>}
                liveSignals={<div>Files submitted: 3</div>}
                analysisContext={<div>Context content</div>}
                onCancel={jest.fn()}
            />
        );

        expect(screen.getByRole("heading", { name: /live signals/i })).toBeInTheDocument();
        expect(screen.getByText("Files submitted: 3")).toBeInTheDocument();
    });

    it("given the layout, when rendered, then it shows the Analysis Context section containing the given content", () => {
        render(
            <AnalysisProgressLayout
                progress={<div>Progress content</div>}
                analysisContext={<div>Context content</div>}
                onCancel={jest.fn()}
            />
        );

        expect(screen.getByRole("heading", { name: /analysis context/i })).toBeInTheDocument();
        expect(screen.getByText("Context content")).toBeInTheDocument();
    });

    it("given the layout, when rendered, then it offers a Cancel analysis action wired to onCancel", async () => {
        const onCancel = jest.fn();
        render(
            <AnalysisProgressLayout
                progress={<div>Progress content</div>}
                analysisContext={<div>Context content</div>}
                onCancel={onCancel}
            />
        );

        await userEvent.click(screen.getByRole("button", { name: /cancel analysis/i }));
        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("given the layout, when rendered, then the grid collapses to one column below the desktop breakpoint", () => {
        render(
            <AnalysisProgressLayout
                progress={<div>Progress content</div>}
                analysisContext={<div>Context content</div>}
                onCancel={jest.fn()}
            />
        );

        expect(screen.getByTestId("analysis-progress-layout")).toHaveClass("lg:grid-cols-[1fr_320px]");
    });

    it("given the layout, when rendered, then the sidebar cards stack in Live Signals, Analysis Context, Cancel Analysis order", () => {
        render(
            <AnalysisProgressLayout
                progress={<div>Progress content</div>}
                liveSignals={<div>Files submitted: 3</div>}
                analysisContext={<div>Context content</div>}
                onCancel={jest.fn()}
            />
        );

        const liveSignals = screen.getByRole("heading", { name: /live signals/i });
        const analysisContext = screen.getByRole("heading", { name: /analysis context/i });
        const cancelButton = screen.getByRole("button", { name: /cancel analysis/i });

        expect(liveSignals.compareDocumentPosition(analysisContext) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(analysisContext.compareDocumentPosition(cancelButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
});
