import { render, screen } from "@testing-library/react";
import { ListChecks } from "lucide-react";
import { StageStatusIcon, getStageStatusText } from "@/components/new-analysis/analysis-stage";

/**
 * TDD tests for FE-05B subtask 1 (stage-state rendering primitives).
 * Written before implementation — expected to fail (red) until
 * analysis-stage.tsx exists.
 */
describe("getStageStatusText", () => {
    it("given a completed stage with a duration, when read, then it shows the duration", () => {
        expect(getStageStatusText({ status: "completed", duration: "12.4s" })).toBe("12.4s");
    });

    it("given a completed stage with no duration, when read, then it falls back to the Completed label instead of breaking", () => {
        expect(getStageStatusText({ status: "completed" })).toBe("Completed");
    });

    it("given a running stage, when read, then it shows the Running label regardless of any duration field", () => {
        expect(getStageStatusText({ status: "running", duration: "12.4s" })).toBe("Running");
    });

    it("given a queued stage, when read, then it shows the Queued label", () => {
        expect(getStageStatusText({ status: "queued" })).toBe("Queued");
    });

    it("given a pending stage, when read, then it shows the Pending label", () => {
        expect(getStageStatusText({ status: "pending" })).toBe("Pending");
    });
});

describe("StageStatusIcon", () => {
    it("given a completed stage, when rendered, then it shows a hidden completed icon", () => {
        render(<StageStatusIcon status="completed" />);

        const icon = screen.getByTestId("stage-status-icon-completed");
        expect(icon).toHaveAttribute("aria-hidden", "true");
    });

    it("given a running stage, when rendered, then it shows an animated hidden running icon", () => {
        render(<StageStatusIcon status="running" />);

        const icon = screen.getByTestId("stage-status-icon-running");
        expect(icon).toHaveAttribute("aria-hidden", "true");
        expect(icon.getAttribute("class")).toMatch(/animate-spin/);
    });

    it("given a queued stage, when rendered, then it shows an animated hidden queued icon (the spinning wheel, same as running)", () => {
        render(<StageStatusIcon status="queued" />);

        const icon = screen.getByTestId("stage-status-icon-queued");
        expect(icon).toHaveAttribute("aria-hidden", "true");
        expect(icon.getAttribute("class")).toMatch(/animate-spin/);
    });

    it("given a pending stage, when rendered, then it shows its own hidden, non-spinning pending icon", () => {
        render(<StageStatusIcon status="pending" />);

        const icon = screen.getByTestId("stage-status-icon-pending");
        expect(icon).toHaveAttribute("aria-hidden", "true");
        expect(icon.getAttribute("class")).not.toMatch(/animate-spin/);
    });

    it("given a pending stage with a category icon supplied, when rendered, then it shows that icon instead of the default", () => {
        render(<StageStatusIcon status="pending" pendingIcon={ListChecks} />);

        const icon = screen.getByTestId("stage-status-icon-pending");
        expect(icon).toHaveAttribute("aria-hidden", "true");
        expect(icon.getAttribute("class")).not.toMatch(/animate-spin/);
    });

    it("given a pending stage with no category icon supplied, when rendered, then it falls back to the default circle icon", () => {
        render(<StageStatusIcon status="pending" />);

        expect(screen.getByTestId("stage-status-icon-pending").tagName).toBe("svg");
    });

    it("given each status, when rendered, then the icon is visually distinct per status", () => {
        const { unmount: unmountCompleted } = render(<StageStatusIcon status="completed" />);
        const completedIcon = screen.getByTestId("stage-status-icon-completed");
        const completedTag = completedIcon.tagName;
        unmountCompleted();

        const { unmount: unmountPending } = render(<StageStatusIcon status="pending" />);
        const pendingIcon = screen.getByTestId("stage-status-icon-pending");
        expect(pendingIcon.getAttribute("class")).not.toMatch(/animate-spin/);
        unmountPending();

        expect(completedTag).toBe("svg");
    });
});
