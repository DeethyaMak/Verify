import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AnalysisPage } from "@/components/new-analysis/analysis-page";
import type { AnalysisDraft } from "@/lib/analysis";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";

const DRAFT: AnalysisDraft = { source: "snippet", code: "a\nb", language: "python", context: EMPTY_PROJECT_CONTEXT };

describe("AnalysisPage", () => {
    it("shows Analysis as the current step and what is being analyzed", () => {
        render(<AnalysisPage draft={DRAFT} error={null} onCancel={jest.fn()} onRetry={jest.fn()} />);

        expect(screen.getByTestId("workflow-step-analysis")).toHaveAttribute("aria-current", "step");
        expect(screen.getByTestId("workflow-step-input")).toHaveTextContent("(completed)");
        expect(screen.getByText("Pasted snippet · 2 lines · Python")).toBeInTheDocument();
        expect(screen.getByRole("progressbar", { name: "Analysis in progress" })).toBeInTheDocument();
    });

    it("lets the user cancel while analyzing", async () => {
        const onCancel = jest.fn();
        render(<AnalysisPage draft={DRAFT} error={null} onCancel={onCancel} onRetry={jest.fn()} />);

        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("shows the error with retry and edit actions", async () => {
        const onRetry = jest.fn();
        const onCancel = jest.fn();
        render(<AnalysisPage draft={DRAFT} error="Server unreachable." onCancel={onCancel} onRetry={onRetry} />);

        expect(screen.getByRole("alert")).toHaveTextContent("Server unreachable.");
        expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole("button", { name: "Try again" }));
        await userEvent.click(screen.getByRole("button", { name: "Edit input" }));

        expect(onRetry).toHaveBeenCalledTimes(1);
        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("lists each file when several are being analyzed", () => {
        const files: AnalysisDraft = {
            source: "files",
            files: [new File(["a"], "a.py"), new File(["b"], "b.ts")],
            context: EMPTY_PROJECT_CONTEXT,
        };
        render(<AnalysisPage draft={files} error={null} onCancel={jest.fn()} onRetry={jest.fn()} />);

        expect(screen.getByText("2 files")).toBeInTheDocument();
        expect(screen.getByRole("list", { name: "Files being analyzed" }).children).toHaveLength(2);
    });

    it("shows a sign-in CTA instead of retry when the guest analysis cap has been reached", async () => {
        const onRetry = jest.fn();
        const onCancel = jest.fn();
        render(
            <MemoryRouter>
                <AnalysisPage
                    draft={DRAFT}
                    error="Sign in to keep analyzing code."
                    capReached
                    onCancel={onCancel}
                    onRetry={onRetry}
                />
            </MemoryRouter>
        );

        expect(screen.getByRole("alert")).toHaveTextContent("Sign in to keep analyzing code.");
        expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login");

        await userEvent.click(screen.getByRole("button", { name: "Edit input" }));
        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onRetry).not.toHaveBeenCalled();
    });
});