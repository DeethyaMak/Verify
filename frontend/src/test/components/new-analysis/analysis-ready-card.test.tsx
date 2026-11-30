import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { AnalysisReadyCard } from "@/components/new-analysis/analysis-ready-card";

describe("AnalysisReadyCard", () => {
    it("shows the file readiness summary, the fetched estimate, and the privacy notice", () => {
        render(<AnalysisReadyCard inputMethod="upload" isReady fileCount={3} estimateLabel="1–2 min" />);

        expect(screen.getByTestId("analysis-ready-card")).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent("Ready to analyze");
        expect(screen.getByRole("status")).toHaveTextContent("3 files · 1–2 min");
        expect(screen.getByText("Encrypted in transit. Never used to train models.")).toBeInTheDocument();
    });

    it("shows the snippet label with the unified file count", () => {
        render(<AnalysisReadyCard inputMethod="snippet" isReady fileCount={1} estimateLabel="under 1 min" />);

        expect(screen.getByRole("status")).toHaveTextContent("Snippet ready");
        expect(screen.getByRole("status")).toHaveTextContent("1 file · under 1 min");
    });

    it("uses singular/plural file count labels", () => {
        const { rerender } = render(<AnalysisReadyCard inputMethod="upload" isReady fileCount={1} />);

        expect(screen.getByRole("status")).toHaveTextContent("1 file");

        rerender(<AnalysisReadyCard inputMethod="upload" isReady fileCount={2} />);
        expect(screen.getByRole("status")).toHaveTextContent("2 files");
    });

    it("shows a mode-agnostic awaiting-input state with a muted icon and no layout shift", () => {
        render(<AnalysisReadyCard inputMethod="snippet" fileCount={0} />);

        expect(screen.getByRole("button", { name: /analyze code/i })).toBeDisabled();
        expect(screen.getByRole("status")).toHaveTextContent("Awaiting input");
        expect(screen.getByRole("status")).toHaveTextContent("0 files");
        // Always renders an icon slot (muted when not ready), so the layout doesn't shift once ready.
        expect(screen.getByRole("status").querySelector("svg")).toBeInTheDocument();
    });

    it("shows 'Estimating…' while the estimate is in flight, and never a static fallback", () => {
        render(<AnalysisReadyCard inputMethod="upload" isReady fileCount={2} isEstimating estimateLabel={null} />);

        expect(screen.getByRole("status")).toHaveTextContent("Estimating…");
        expect(screen.queryByText(/under 1 min|1–2 min|2–5 min/)).not.toBeInTheDocument();
    });

    it("omits the estimate segment entirely when it's unavailable, rather than falling back to a static string", () => {
        render(<AnalysisReadyCard inputMethod="upload" isReady fileCount={2} estimateLabel={null} />);

        expect(screen.getByRole("status")).toHaveTextContent("2 files");
        expect(screen.queryByText(/·/)).not.toBeInTheDocument();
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
