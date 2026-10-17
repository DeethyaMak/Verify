import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { AnalysisReadyCard } from "@/components/new-analysis/analysis-ready-card";

describe("AnalysisReadyCard", () => {
    it("shows the file readiness summary and privacy notice", () => {
        render(<AnalysisReadyCard inputMethod="upload" isReady fileCount={3} />);

        expect(screen.getByTestId("analysis-ready-card")).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent("Ready to analyze");
        expect(screen.getByRole("status")).toHaveTextContent("3 files · estimated 1–2 min");
        expect(screen.getByText("Encrypted in transit. Never used to train models.")).toBeInTheDocument();
    });

    it("shows the snippet label and current line count", () => {
        render(<AnalysisReadyCard inputMethod="snippet" isReady lineCount={16} />);

        expect(screen.getByRole("status")).toHaveTextContent("Snippet ready");
        expect(screen.getByRole("status")).toHaveTextContent("16 lines · estimated under 1 min");
    });

    it("uses singular count labels", () => {
        const { rerender } = render(<AnalysisReadyCard inputMethod="upload" isReady fileCount={1} />);

        expect(screen.getByRole("status")).toHaveTextContent("1 file · estimated 1–2 min");

        rerender(<AnalysisReadyCard inputMethod="snippet" isReady lineCount={1} />);
        expect(screen.getByRole("status")).toHaveTextContent("1 line · estimated under 1 min");
    });

    it("disables the CTA and explains how to become ready", () => {
        render(<AnalysisReadyCard inputMethod="snippet" />);

        expect(screen.getByRole("button", { name: /analyze code/i })).toBeDisabled();
        expect(screen.getByRole("status")).toHaveTextContent("Paste code to begin");
    });

    it("calls onAnalyze when ready and the CTA is clicked", async () => {
        const onAnalyze = jest.fn();
        render(<AnalysisReadyCard inputMethod="snippet" isReady onAnalyze={onAnalyze} />);

        await userEvent.click(screen.getByRole("button", { name: /analyze code/i }));

        expect(onAnalyze).toHaveBeenCalledTimes(1);
    });

    it("shows a busy, disabled CTA while analysis is starting", () => {
        render(<AnalysisReadyCard inputMethod="upload" isReady isSubmitting />);

        expect(screen.getByRole("button", { name: "Starting analysis…" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Starting analysis…" })).toHaveAttribute("aria-busy", "true");
    });
});
