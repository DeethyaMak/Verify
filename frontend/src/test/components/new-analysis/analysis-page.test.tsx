import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AnalysisPage } from "@/components/new-analysis/analysis-page";
import type { AnalysisDraft } from "@/lib/analysis";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { jobStages, jobStatus, RUNNING_JOB } from "../../fixtures/jobs";

const DRAFT: AnalysisDraft = { source: "snippet", code: "a\nb", language: "python", context: EMPTY_PROJECT_CONTEXT };

describe("AnalysisPage", () => {
    it("shows Analysis as the current step and what is being analyzed", () => {
        render(<AnalysisPage draft={DRAFT} error={null} onCancel={jest.fn()} onRetry={jest.fn()} />);

        expect(screen.getByTestId("workflow-step-analysis")).toHaveAttribute("aria-current", "step");
        expect(screen.getByTestId("workflow-step-input")).toHaveTextContent("(completed)");
        expect(screen.getByText("Pasted snippet · 2 lines · Python")).toBeInTheDocument();
        expect(screen.getByRole("progressbar", { name: "Analysis in progress" })).toBeInTheDocument();
    });

    /**
     * Regression test (FE-05A subtask 3 / Clarification 4): WorkflowStepper
     * already derives completed/current/inactive purely from stepNumber vs.
     * currentStep, so passing currentStep="analysis" must mark Input
     * completed, Analysis current, and Results inactive with no further
     * production changes.
     */
    it("renders the full Input=completed, Analysis=current, Results=inactive workflow contract", () => {
        render(<AnalysisPage draft={DRAFT} error={null} onCancel={jest.fn()} onRetry={jest.fn()} />);

        const input = screen.getByTestId("workflow-step-input");
        const analysis = screen.getByTestId("workflow-step-analysis");
        const results = screen.getByTestId("workflow-step-results");

        expect(input).toHaveTextContent("(completed)");
        expect(input).not.toHaveAttribute("aria-current");

        expect(analysis).toHaveAttribute("aria-current", "step");
        expect(analysis).not.toHaveTextContent("(completed)");

        expect(results).not.toHaveAttribute("aria-current");
        expect(results).not.toHaveTextContent("(completed)");
    });

    it("shows the AnalysisStatusBadge instead of PrivacyBadge on the Analysis stage", () => {
        render(<AnalysisPage draft={DRAFT} error={null} onCancel={jest.fn()} onRetry={jest.fn()} />);

        expect(screen.getByTestId("analysis-status-badge")).toBeInTheDocument();
        expect(screen.queryByTestId("privacy-badge")).not.toBeInTheDocument();
    });

    /**
     * FE-05A subtask 4 / Acceptance Criteria: status must be communicated by
     * text and an icon, not color alone, when the badge is actually rendered
     * on this page (not just in AnalysisStatusBadge's own isolated tests).
     */
    it("communicates the AnalysisStatusBadge's status via text and an icon, not color alone", () => {
        render(<AnalysisPage draft={DRAFT} error={null} onCancel={jest.fn()} onRetry={jest.fn()} />);

        const badge = screen.getByTestId("analysis-status-badge");
        expect(badge).toHaveTextContent(/analysis in progress/i);
        expect(badge.querySelector("svg[aria-hidden='true']")).toBeInTheDocument();
    });

    it("includes the project name in the title when available", () => {
        const draft: AnalysisDraft = {
            ...DRAFT,
            context: { ...EMPTY_PROJECT_CONTEXT, projectName: "Authentication Service" },
        };
        render(<AnalysisPage draft={draft} error={null} onCancel={jest.fn()} onRetry={jest.fn()} />);

        expect(screen.getByRole("heading", { name: "Analyzing Authentication Service" })).toBeInTheDocument();
    });

    it("shows the Analysis Context card with the real project/framework fields and a started time", () => {
        const draft: AnalysisDraft = {
            ...DRAFT,
            context: { ...EMPTY_PROJECT_CONTEXT, projectName: "Authentication Service", framework: "Django" },
        };
        render(<AnalysisPage draft={draft} error={null} onCancel={jest.fn()} onRetry={jest.fn()} />);

        expect(screen.getByRole("heading", { name: /analysis context/i })).toBeInTheDocument();
        expect(screen.getByText("Authentication Service")).toBeInTheDocument();
        expect(screen.getByText("Django")).toBeInTheDocument();
        expect(screen.getByText("Started")).toBeInTheDocument();
    });

    it("omits the Live Signals card for a pasted snippet (no real signal to show)", () => {
        render(<AnalysisPage draft={DRAFT} error={null} onCancel={jest.fn()} onRetry={jest.fn()} />);

        expect(screen.queryByRole("heading", { name: /live signals/i })).not.toBeInTheDocument();
    });

    it("shows the Live Signals card with the real files-submitted count for a multi-file draft", () => {
        const files: AnalysisDraft = {
            source: "files",
            files: [new File(["a"], "a.py"), new File(["b"], "b.ts")],
            context: EMPTY_PROJECT_CONTEXT,
        };
        render(<AnalysisPage draft={files} error={null} onCancel={jest.fn()} onRetry={jest.fn()} />);

        expect(screen.getByRole("heading", { name: /live signals/i })).toBeInTheDocument();
        expect(screen.getByText("2 files submitted")).toBeInTheDocument();
    });

    it("lets the user cancel while analyzing", async () => {
        const onCancel = jest.fn();
        render(<AnalysisPage draft={DRAFT} error={null} onCancel={onCancel} onRetry={jest.fn()} />);

        await userEvent.click(screen.getByRole("button", { name: "Cancel analysis" }));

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

describe("AnalysisPage with a backend job", () => {
    const FILES: AnalysisDraft = {
        source: "files",
        files: [new File(["a"], "a.py"), new File(["b"], "b.ts")],
        context: EMPTY_PROJECT_CONTEXT,
    };
    const props = { draft: FILES, error: null, onCancel: jest.fn(), onRetry: jest.fn() };
    const rows = () => screen.getAllByTestId("analysis-stage-row").map((row) => `${row.dataset.status} ${row.textContent}`);

    it("shows the real percentage, each stage and how long finished ones took", () => {
        render(<AnalysisPage {...props} job={RUNNING_JOB} />);

        expect(screen.getByRole("progressbar", { name: "Analysis progress" })).toHaveAttribute("aria-valuenow", "35");
        expect(screen.getByTestId("analysis-percent")).toHaveTextContent("35%");
        expect(screen.queryByRole("progressbar", { name: "Analysis in progress" })).not.toBeInTheDocument();
        expect(rows()).toEqual([
            expect.stringMatching(/^completed Reading files1\.2s/),
            expect.stringMatching(/^completed Linking related files1\.2s/),
            "running Reviewing filesRunning",
            "pending Cross-file checksPending",
        ]);
    });

    it("shows the files and lines the backend has measured, and the time it expects to need", () => {
        render(<AnalysisPage {...props} job={RUNNING_JOB} />);

        const signals = screen.getByTestId("live-signals-card");
        expect(signals).toHaveTextContent("Files indexed3 / 3");
        expect(signals).toHaveTextContent("Lines inspected1,240");
        expect(signals).not.toHaveTextContent(/data-flow|rules evaluated/i);
        expect(screen.getByTestId("analysis-context-card")).toHaveTextContent("Estimated remainingAbout 25s");
    });

    it("says it is waiting while the job is queued", () => {
        render(<AnalysisPage {...props} job={jobStatus()} />);

        expect(screen.getByRole("status")).toHaveTextContent("Waiting to start… 0s elapsed");
    });

    it("lists the saving step only when the results will be saved", () => {
        const { rerender } = render(<AnalysisPage {...props} job={RUNNING_JOB} />);
        expect(screen.queryByText("Saving to history")).not.toBeInTheDocument();

        rerender(<AnalysisPage {...props} job={RUNNING_JOB} signedIn />);

        expect(screen.getByText("Saving to history")).toBeInTheDocument();
    });

    it("disables Cancel while the cancellation is on its way", () => {
        render(<AnalysisPage {...props} job={RUNNING_JOB} cancelling />);

        expect(screen.getByRole("button", { name: "Cancelling…" })).toBeDisabled();
    });

    it.each([
        [true, true],
        [false, false],
    ])("explains a cancellation that failed (too late: %s)", (tooLate, disabled) => {
        render(<AnalysisPage {...props} job={RUNNING_JOB} cancelProblem={{ message: "No luck.", tooLate }} />);

        expect(screen.getByTestId("cancel-problem")).toHaveTextContent("No luck.");
        const button = screen.getByRole("button", { name: "Cancel analysis" });
        if (disabled) expect(button).toBeDisabled();
        else expect(button).toBeEnabled();
    });

    it("shows which stage failed and why each file did, without claiming to be in progress", () => {
        const failed = jobStatus({
            status: "failed",
            progressPercent: 85,
            stages: jobStages({ parsing: "completed", relationships: "completed", file_review: "failed", project_review: "skipped", saving: "skipped" }),
        });
        render(
            <AnalysisPage
                {...props}
                job={failed}
                error="None of the files could be reviewed."
                fileErrors={[
                    { path: "a.py", message: "The review failed." },
                    { path: "notes.txt", message: "Unsupported file type." },
                ]}
            />
        );

        const alert = screen.getByRole("alert");
        expect(within(alert).getAllByRole("listitem")).toHaveLength(2);
        expect(alert).toHaveTextContent("notes.txt: Unsupported file type.");
        expect(rows().pop()).toBe("failed Reviewing filesFailed");
        expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
        expect(screen.queryByTestId("analysis-status-badge")).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Edit input" })).toBeEnabled();
    });

    it("does not repeat reasons that only say what the message already says", () => {
        const same = ["a.py", "b.py"].map((path) => ({ path, message: "The review failed." }));
        render(<AnalysisPage {...props} error="The review failed." fileErrors={same} />);

        expect(within(screen.getByRole("alert")).queryByRole("listitem")).not.toBeInTheDocument();
    });
});
