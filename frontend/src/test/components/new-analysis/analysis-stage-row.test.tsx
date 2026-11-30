import { render, screen } from "@testing-library/react";
import { ListChecks } from "lucide-react";
import { AnalysisStageRow } from "@/components/new-analysis/analysis-stage-row";

/**
 * TDD tests for FE-05B subtask 2 (AnalysisStageRow). Written before
 * implementation — expected to fail (red) until analysis-stage-row.tsx
 * exists.
 */
describe("AnalysisStageRow", () => {
    it("given a completed stage with a duration, when rendered, then it shows the name, description, and duration", () => {
        render(
            <AnalysisStageRow
                name="Parsing & indexing"
                description="Building the project's syntax tree and import graph."
                status="completed"
                duration="12.4s"
            />
        );

        const row = screen.getByTestId("analysis-stage-row");
        expect(row).toHaveTextContent("Parsing & indexing");
        expect(row).toHaveTextContent("Building the project's syntax tree and import graph.");
        expect(row).toHaveTextContent("12.4s");
    });

    it("given a completed stage with no duration, when rendered, then it falls back to the Completed label instead of breaking", () => {
        render(<AnalysisStageRow name="Static analysis" status="completed" />);

        expect(screen.getByTestId("analysis-stage-row")).toHaveTextContent("Completed");
    });

    it("given a running stage, when rendered, then it shows the Running label and an animated icon", () => {
        render(<AnalysisStageRow name="Security review" status="running" />);

        const row = screen.getByTestId("analysis-stage-row");
        expect(row).toHaveTextContent("Running");
        expect(row.querySelector("[data-testid='stage-status-icon-running']")).toBeInTheDocument();
    });

    it("given a queued stage, when rendered, then it shows the Queued label", () => {
        render(<AnalysisStageRow name="Complexity & maintainability" status="queued" />);

        expect(screen.getByTestId("analysis-stage-row")).toHaveTextContent("Queued");
    });

    it("given a pending stage, when rendered, then it shows the Pending label with its own non-spinning icon", () => {
        render(<AnalysisStageRow name="Standards & best practices" status="pending" />);

        const row = screen.getByTestId("analysis-stage-row");
        expect(row).toHaveTextContent("Pending");
        expect(row.querySelector("[data-testid='stage-status-icon-pending']")).toBeInTheDocument();
        expect(row.querySelector("[data-testid='stage-status-icon-pending']")?.getAttribute("class")).not.toMatch(
            /animate-spin/
        );
    });

    it("given a pending stage with a category icon, when rendered, then it shows that icon instead of the default circle", () => {
        render(<AnalysisStageRow name="Preparing findings" status="pending" icon={ListChecks} />);

        const row = screen.getByTestId("analysis-stage-row");
        expect(row.querySelector("[data-testid='stage-status-icon-pending']")).toBeInTheDocument();
    });

    it("given a queued stage, when rendered, then it shows the same spinning wheel icon used for running", () => {
        render(<AnalysisStageRow name="Complexity & maintainability" status="queued" />);

        const row = screen.getByTestId("analysis-stage-row");
        const icon = row.querySelector("[data-testid='stage-status-icon-queued']");
        expect(icon).toBeInTheDocument();
        expect(icon?.getAttribute("class")).toMatch(/animate-spin/);
    });

    it("given each status, when rendered, then the row exposes its status as data for visual-distinctness styling", () => {
        const { rerender } = render(<AnalysisStageRow name="Stage" status="completed" />);
        expect(screen.getByTestId("analysis-stage-row")).toHaveAttribute("data-status", "completed");

        rerender(<AnalysisStageRow name="Stage" status="running" />);
        expect(screen.getByTestId("analysis-stage-row")).toHaveAttribute("data-status", "running");

        rerender(<AnalysisStageRow name="Stage" status="queued" />);
        expect(screen.getByTestId("analysis-stage-row")).toHaveAttribute("data-status", "queued");

        rerender(<AnalysisStageRow name="Stage" status="pending" />);
        expect(screen.getByTestId("analysis-stage-row")).toHaveAttribute("data-status", "pending");
    });

    it("given no description, when rendered, then it renders cleanly without a description element", () => {
        render(<AnalysisStageRow name="Preparing findings" status="pending" />);

        expect(screen.getByTestId("analysis-stage-row")).toHaveTextContent("Preparing findings");
    });

    it("given a very long description, when rendered, then it is visually contained rather than overflowing the row", () => {
        const longDescription =
            "This is an unusually long short-description string meant to exercise containment behavior across a very wide range of possible stage descriptions that a caller might supply in production.";
        render(<AnalysisStageRow name="Static analysis" description={longDescription} status="completed" duration="28.1s" />);

        const description = screen.getByTestId("analysis-stage-row-description");
        expect(description).toHaveTextContent(longDescription);
        expect(description.className).toMatch(/truncate|line-clamp|overflow-hidden/);
    });

    it("given the status is communicated via text, when an icon is aria-hidden, then state is not conveyed by color alone", () => {
        render(<AnalysisStageRow name="Parsing & indexing" status="completed" duration="12.4s" />);

        const row = screen.getByTestId("analysis-stage-row");
        const icon = row.querySelector("svg");
        expect(icon).toHaveAttribute("aria-hidden", "true");
        expect(row).toHaveTextContent("12.4s");
    });
});
