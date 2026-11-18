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

    it("given metrics are supplied and no status is specified, when rendered, then a green LIVE badge appears next to the Live Signals heading", () => {
        render(
            <LiveAnalysisSidebar
                metrics={{ linesInspected: 1842 }}
                startedAt={startedAt}
                onCancel={() => { }}
            />
        );

        const badge = screen.getByTestId("live-signals-badge");
        expect(badge).toHaveTextContent("LIVE");
        expect(badge.className).toMatch(/text-success/);
        const dot = badge.querySelector("[data-testid='live-signals-badge-dot']");
        expect(dot).toBeInTheDocument();
        expect(dot?.className).toMatch(/bg-success/);
        // The badge is a sibling of the heading, not nested inside it, so the
        // heading's accessible name stays exactly "Live Signals".
        expect(screen.getByRole("heading", { level: 2, name: "Live Signals" })).toBeInTheDocument();
    });

    it("given status is cancelled, when rendered, then the badge reads CANCELLED and its dot is not green", () => {
        render(
            <LiveAnalysisSidebar
                metrics={{ linesInspected: 1842 }}
                startedAt={startedAt}
                onCancel={() => { }}
                status="cancelled"
            />
        );

        const badge = screen.getByTestId("live-signals-badge");
        expect(badge).toHaveTextContent("CANCELLED");
        expect(badge.className).not.toMatch(/text-success/);
        const dot = badge.querySelector("[data-testid='live-signals-badge-dot']");
        expect(dot?.className).not.toMatch(/bg-success/);
    });

    it("given status is failed, when rendered, then the badge reads FAILED and its dot is not green", () => {
        render(
            <LiveAnalysisSidebar
                metrics={{ linesInspected: 1842 }}
                startedAt={startedAt}
                onCancel={() => { }}
                status="failed"
            />
        );

        const badge = screen.getByTestId("live-signals-badge");
        expect(badge).toHaveTextContent("FAILED");
        expect(badge.className).not.toMatch(/text-success/);
        const dot = badge.querySelector("[data-testid='live-signals-badge-dot']");
        expect(dot?.className).not.toMatch(/bg-success/);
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

    it("given the sidebar, when rendered, then the Cancel area has no surrounding card chrome", () => {
        const { container } = render(<LiveAnalysisSidebar startedAt={startedAt} onCancel={() => { }} />);

        // Live Signals (omitted here) + Analysis Context are the only two card
        // sections; the Cancel button and its note are not wrapped in a third.
        expect(container.querySelectorAll(".bg-surface-raised")).toHaveLength(1);
        const cancelButton = screen.getByRole("button", { name: "Cancel analysis" });
        expect(cancelButton.closest(".bg-surface-raised")).toBeNull();
    });

    it("given status is not running, when rendered, then the estimated-remaining value does not use the purple in-progress accent", () => {
        render(
            <LiveAnalysisSidebar
                startedAt={startedAt}
                estimatedRemaining="~38 sec"
                onCancel={() => { }}
                status="cancelled"
            />
        );

        expect(screen.getByText("~38 sec").className).not.toMatch(/text-brand-soft/);
    });
});
