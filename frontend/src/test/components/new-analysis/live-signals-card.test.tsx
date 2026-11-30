import { render, screen } from "@testing-library/react";
import { LiveSignalsCard } from "@/components/new-analysis/live-signals-card";

/**
 * TDD tests for FE-05C subtasks 1-2 (LiveSignalsCard). Metrics and the
 * optional trace line are all optional, caller-supplied props (FE-05C
 * Clarification 4) — no computation, no fabricated values.
 */
describe("LiveSignalsCard", () => {
    it("given all four metrics, when rendered, then it shows each labeled metric value", () => {
        render(
            <LiveSignalsCard
                metrics={{
                    filesIndexed: { completed: 3, total: 3 },
                    linesInspected: 1842,
                    dataFlowPaths: 47,
                    rulesEvaluated: 186,
                }}
            />
        );

        const content = screen.getByTestId("live-signals-metrics");
        expect(content).toHaveTextContent("Files indexed");
        expect(content).toHaveTextContent("3 / 3");
        expect(content).toHaveTextContent("Lines inspected");
        expect(content).toHaveTextContent("1,842");
        expect(content).toHaveTextContent("Data-flow paths");
        expect(content).toHaveTextContent("47");
        expect(content).toHaveTextContent("Rules evaluated");
        expect(content).toHaveTextContent("186");
    });

    it("given no metrics prop, when rendered, then it does not throw and renders no metric rows", () => {
        render(<LiveSignalsCard />);

        expect(screen.getByTestId("live-signals-metrics")).toBeInTheDocument();
        expect(screen.queryByText("Files indexed")).not.toBeInTheDocument();
    });

    it("given only some metrics supplied, when rendered, then only the supplied metrics render", () => {
        render(<LiveSignalsCard metrics={{ linesInspected: 1842 }} />);

        const content = screen.getByTestId("live-signals-metrics");
        expect(content).toHaveTextContent("Lines inspected");
        expect(content).toHaveTextContent("1,842");
        expect(screen.queryByText("Files indexed")).not.toBeInTheDocument();
        expect(screen.queryByText("Data-flow paths")).not.toBeInTheDocument();
        expect(screen.queryByText("Rules evaluated")).not.toBeInTheDocument();
    });

    it("given filesIndexed with completed less than total, when rendered, then it shows the fraction as-is", () => {
        render(<LiveSignalsCard metrics={{ filesIndexed: { completed: 1, total: 3 } }} />);

        expect(screen.getByTestId("live-signals-metrics")).toHaveTextContent("1 / 3");
    });

    it("given a trace string, when rendered, then it renders with monospace styling", () => {
        render(<LiveSignalsCard trace="Tracing req.body.email → db.query()" />);

        const trace = screen.getByTestId("live-signals-trace");
        expect(trace).toHaveTextContent("Tracing req.body.email → db.query()");
        expect(trace.className).toMatch(/font-mono/);
    });

    it("given a trace string, when rendered, then a decorative icon appears to the left of the trace text", () => {
        render(<LiveSignalsCard trace="Tracing req.body.email → db.query()" />);

        const trace = screen.getByTestId("live-signals-trace");
        const icon = trace.querySelector("svg[aria-hidden='true']");
        expect(icon).toBeInTheDocument();
        expect(trace).toHaveTextContent("Tracing req.body.email → db.query()");
    });

    it("given no trace prop, when rendered, then it does not render a trace line", () => {
        render(<LiveSignalsCard />);

        expect(screen.queryByTestId("live-signals-trace")).not.toBeInTheDocument();
    });
});
