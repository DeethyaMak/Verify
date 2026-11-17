import { render, screen } from "@testing-library/react";
import { LiveAnalysisSidebar } from "@/components/new-analysis/live-analysis-sidebar";

/**
 * TDD tests for FE-05C subtask 5 (LiveAnalysisSidebar). Written before
 * implementation — expected to fail (red) until live-analysis-sidebar.tsx
 * exists. This is a standalone composition of LiveSignalsCard,
 * AnalysisContextCard, and CancelAnalysisButton for unit/visual testing
 * only (FE-05C Clarification 2) — it is not wired into analysis-page.tsx
 * or AnalysisProgressLayout in this ticket.
 */
describe("LiveAnalysisSidebar", () => {
    const startedAt = new Date(2024, 0, 1, 10, 42, 18);

    it("given full props, when rendered, then Live Signals, Analysis Context, and Cancel sections all appear in order", () => {
        render(
            <LiveAnalysisSidebar
                metrics={{ linesInspected: 1842 }}
                trace="Tracing req.body.email → db.query()"
                project="Authentication Service"
                framework="Node.js / NestJS"
                startedAt={startedAt}
                estimatedRemaining="~38 sec"
                onCancel={() => { }}
            />
        );

        const sections = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
        expect(sections).toEqual(["Live Signals", "Analysis Context"]);
        expect(screen.getByTestId("live-signals-metrics")).toHaveTextContent("Lines inspected");
        expect(screen.getByTestId("analysis-context-content")).toHaveTextContent("Authentication Service");
        expect(screen.getByRole("button", { name: "Cancel analysis" })).toBeInTheDocument();
    });

    it("given no metrics and no trace, when rendered, then the Live Signals section is omitted entirely", () => {
        render(<LiveAnalysisSidebar startedAt={startedAt} onCancel={() => { }} />);

        expect(screen.queryByText("Live Signals")).not.toBeInTheDocument();
        expect(screen.getByText("Analysis Context")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Cancel analysis" })).toBeInTheDocument();
    });

    it("given the sidebar, when rendered, then its sections stack vertically with consistent spacing", () => {
        const { container } = render(<LiveAnalysisSidebar startedAt={startedAt} onCancel={() => { }} />);

        expect(container.firstElementChild?.className).toMatch(/flex-col/);
        expect(container.firstElementChild?.className).toMatch(/gap-4/);
    });

    it("given isCancelling is true, when rendered, then the composed Cancel button is disabled", () => {
        render(<LiveAnalysisSidebar startedAt={startedAt} onCancel={() => { }} isCancelling />);

        expect(screen.getByRole("button", { name: "Cancelling…" })).toBeDisabled();
    });
});
