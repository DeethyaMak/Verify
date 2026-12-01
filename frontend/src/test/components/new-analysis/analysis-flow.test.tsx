import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AnalysisFlow } from "@/components/new-analysis/analysis-flow";
import { runAnalysis, type RunOptions } from "@/lib/analysis";
import { AnalysisCancelledError, AnalysisFailedError } from "@/lib/analysis-job";
import { ApiError, cancelAnalysisJob } from "@/lib/api";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { AuthContext, SIGNED_OUT } from "@/components/auth/auth-context";
import { RUNNING_JOB } from "../../fixtures/jobs";

jest.mock("@/lib/api", () => ({
    ...jest.requireActual("@/lib/api"),
    cancelAnalysisJob: jest.fn(),
}));

jest.mock("@/lib/analysis", () => ({
    ...jest.requireActual("@/lib/analysis"),
    runAnalysis: jest.fn(),
}));

const RESULT = {
    files: [
        {
            path: "main.py",
            language: "python",
            status: "ok",
            error: null,
            summary: "Looks fine overall.",
            issues: [{ line: 1, category: "naming", severity: "info", message: "Vague name.", suggestion: null }],
        },
    ],
};

function createFile(name: string) {
    return new File(["x = 1"], name, { type: "text/plain", lastModified: 1 });
}

async function submitFile(user: ReturnType<typeof userEvent.setup>) {
    await user.upload(screen.getByLabelText("Choose source files"), createFile("main.py"));
    await user.click(screen.getByRole("button", { name: /analyze code/i }));
}

beforeEach(() => {
    jest.mocked(runAnalysis).mockReset();
    jest.mocked(cancelAnalysisJob).mockReset();
});

afterEach(() => {
    jest.useRealTimers();
});

describe("AnalysisFlow", () => {
    it("starts on the Input stage", () => {
        render(<AnalysisFlow />);

        expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
        expect(screen.getByTestId("workflow-step-input")).toHaveAttribute("aria-current", "step");
    });

    it("moves to the Analysis stage while the request is pending, then to Results", async () => {
        const user = userEvent.setup({ applyAccept: false });
        let resolve!: (value: typeof RESULT) => void;
        jest.mocked(runAnalysis).mockReturnValue(new Promise((r) => (resolve = r)) as never);
        render(<AnalysisFlow />);

        await submitFile(user);

        expect(screen.getByTestId("analysis-page")).toBeInTheDocument();
        expect(screen.getByTestId("workflow-step-analysis")).toHaveAttribute("aria-current", "step");
        expect(runAnalysis).toHaveBeenCalledWith(
            { source: "files", files: [expect.objectContaining({ name: "main.py" })], context: EMPTY_PROJECT_CONTEXT },
            expect.objectContaining({ signal: expect.any(AbortSignal) })
        );

        await act(async () => resolve(RESULT));

        expect(screen.getByTestId("results-page")).toBeInTheDocument();
        expect(screen.getByTestId("workflow-step-results")).toHaveAttribute("aria-current", "step");
        expect(screen.getByText("Looks fine overall.")).toBeInTheDocument();
    });

    /**
     * FE-05D: the Results header shows a real completed-at time and duration
     * instead of a fabricated one, computed from AnalysisFlow's own
     * startedAt (already tracked for the Analysis stage) and the moment the
     * request actually resolves.
     */
    it("passes the real start and completion times to the Results page", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date("2026-01-01T10:00:00"));
        const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

        let resolve!: (value: typeof RESULT) => void;
        jest.mocked(runAnalysis).mockReturnValue(new Promise((r) => (resolve = r)) as never);
        render(<AnalysisFlow />);

        await submitFile(user);

        jest.setSystemTime(new Date("2026-01-01T10:01:30"));
        await act(async () => resolve(RESULT));

        expect(await screen.findByTestId("results-page")).toBeInTheDocument();
        expect(screen.getByText(/1m 30s/)).toBeInTheDocument();
    });

    it("keeps the draft on failure and lets the user retry", async () => {
        const user = userEvent.setup({ applyAccept: false });
        jest.mocked(runAnalysis).mockRejectedValueOnce(new Error("Server unreachable."));
        jest.mocked(runAnalysis).mockResolvedValueOnce(RESULT as never);
        render(<AnalysisFlow />);

        await submitFile(user);
        expect(await screen.findByRole("alert")).toHaveTextContent("Server unreachable.");

        await user.click(screen.getByRole("button", { name: "Try again" }));

        expect(await screen.findByTestId("results-page")).toBeInTheDocument();
        expect(runAnalysis).toHaveBeenCalledTimes(2);
    });

    /**
     * PR review follow-up (FE-05A): "Started" in the Analysis Context card
     * should reflect the current attempt, not just the first one.
     * AnalysisFlow.start() runs again on retry while AnalysisPage stays
     * mounted (same stage, same component instance), so startedAt must be
     * owned by AnalysisFlow and passed down, not captured once inside
     * AnalysisPage.
     */
    it("updates the Started time in Analysis Context on retry, not just the first attempt", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date("2026-01-01T10:00:00"));
        const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

        jest.mocked(runAnalysis).mockRejectedValueOnce(new Error("Server unreachable."));
        let resolve!: (value: typeof RESULT) => void;
        jest.mocked(runAnalysis).mockReturnValueOnce(new Promise((r) => (resolve = r)) as never);
        render(<AnalysisFlow />);

        await submitFile(user);
        await screen.findByRole("alert");
        const firstStarted = screen.getByTestId("analysis-context-card").textContent;

        jest.setSystemTime(new Date("2026-01-01T10:05:00"));
        await user.click(screen.getByRole("button", { name: "Try again" }));

        expect(screen.getByTestId("analysis-context-card").textContent).not.toEqual(firstStarted);

        await act(async () => resolve(RESULT));
    });

    it("shows a sign-in CTA instead of retry when the guest analysis cap has been reached", async () => {
        const user = userEvent.setup({ applyAccept: false });
        jest.mocked(runAnalysis).mockRejectedValueOnce(
            new ApiError("Sign in to keep analyzing code.", 403)
        );
        render(
            <MemoryRouter>
                <AnalysisFlow />
            </MemoryRouter>
        );

        await submitFile(user);

        expect(await screen.findByRole("alert")).toHaveTextContent("Sign in to keep analyzing code.");
        expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login");
    });

    it("returns to Input with the file still selected after a failure", async () => {
        const user = userEvent.setup({ applyAccept: false });
        jest.mocked(runAnalysis).mockRejectedValue(new Error("Server unreachable."));
        render(<AnalysisFlow />);

        await submitFile(user);
        await screen.findByRole("alert");
        await user.click(screen.getByRole("button", { name: "Edit input" }));

        expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
        expect(screen.getByText("main.py")).toBeInTheDocument();
    });

    it("ignores a second submission while one is already in flight", async () => {
        const user = userEvent.setup({ applyAccept: false });
        let resolve!: (value: typeof RESULT) => void;
        jest.mocked(runAnalysis).mockReturnValue(new Promise((r) => (resolve = r)) as never);
        render(<AnalysisFlow />);

        await user.upload(screen.getByLabelText("Choose source files"), createFile("main.py"));
        const analyzeButton = screen.getByRole("button", { name: /analyze code/i });

        // Fire both clicks synchronously, in the same tick, before React can
        // re-render away from the Input stage: this is the race the
        // isRunningRef guard protects against (FE-04G).
        act(() => {
            fireEvent.click(analyzeButton);
            fireEvent.click(analyzeButton);
        });

        expect(runAnalysis).toHaveBeenCalledTimes(1);

        await act(async () => resolve(RESULT));
        expect(await screen.findByTestId("results-page")).toBeInTheDocument();
    });

    it("ignores a result that arrives after the user cancelled", async () => {
        const user = userEvent.setup({ applyAccept: false });
        let resolve!: (value: typeof RESULT) => void;
        jest.mocked(runAnalysis).mockReturnValue(new Promise((r) => (resolve = r)) as never);
        render(<AnalysisFlow />);

        await submitFile(user);
        await user.click(screen.getByRole("button", { name: "Cancel analysis" }));
        await act(async () => resolve(RESULT));

        expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
        expect(screen.queryByTestId("results-page")).not.toBeInTheDocument();
    });

    it("edits the input from Results with the draft preserved, and starts fresh on New analysis", async () => {
        const user = userEvent.setup({ applyAccept: false });
        jest.mocked(runAnalysis).mockResolvedValue(RESULT as never);
        render(<AnalysisFlow />);

        await submitFile(user);
        await screen.findByTestId("results-page");

        await user.click(screen.getByRole("button", { name: "Edit input" }));
        expect(screen.getByText("main.py")).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /analyze code/i }));
        await screen.findByTestId("results-page");
        await user.click(screen.getByRole("button", { name: "New analysis" }));

        expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
        expect(screen.queryByText("main.py")).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: /analyze code/i })).toBeDisabled();
    });

    /**
     * FE-05A subtask 5: the Analysis stage shell (title + Analysis Context
     * card) must reflect the real project context entered on Input, when
     * driven through the full AnalysisFlow orchestration, not just when
     * AnalysisPage is unit-tested in isolation with a hand-built draft.
     */
    it("shows the real project context on the Analysis stage once submitted from Input", async () => {
        const user = userEvent.setup({ applyAccept: false });
        let resolve!: (value: typeof RESULT) => void;
        jest.mocked(runAnalysis).mockReturnValue(new Promise((r) => (resolve = r)) as never);
        render(<AnalysisFlow />);

        await user.type(screen.getByLabelText("Project name"), "Auth Service");
        await user.selectOptions(screen.getByLabelText("Framework"), "React");
        await submitFile(user);

        expect(screen.getByTestId("analysis-page")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Analyzing Auth Service" })).toBeInTheDocument();
        const contextCard = screen.getByTestId("analysis-context-card");
        expect(contextCard).toHaveTextContent("Auth Service");
        expect(contextCard).toHaveTextContent("React");

        await act(async () => resolve(RESULT));
    });

    it("sends the project context with the draft and restores it when returning to Input", async () => {
        const user = userEvent.setup({ applyAccept: false });
        jest.mocked(runAnalysis).mockRejectedValue(new Error("Server unreachable."));
        render(<AnalysisFlow />);

        await user.type(screen.getByLabelText("Project name"), "Auth Service");
        await user.type(screen.getByLabelText("Primary goal"), "Security");
        await user.selectOptions(screen.getByLabelText("Framework"), "React");
        await submitFile(user);

        expect(runAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({
                context: { projectName: "Auth Service", primaryGoal: "Security", framework: "React" },
            }),
            expect.objectContaining({ signal: expect.any(AbortSignal) })
        );

        await screen.findByRole("alert");
        await user.click(screen.getByRole("button", { name: "Edit input" }));

        expect(screen.getByLabelText("Project name")).toHaveValue("Auth Service");
        expect(screen.getByLabelText("Primary goal")).toHaveValue("Security");
        expect(screen.getByLabelText("Framework")).toHaveValue("React");
    });

    it("sends no context when the fields are blank, and clears it on New analysis", async () => {
        const user = userEvent.setup({ applyAccept: false });
        jest.mocked(runAnalysis).mockResolvedValue(RESULT as never);
        render(<AnalysisFlow />);

        await submitFile(user);
        await screen.findByTestId("results-page");
        expect(jest.mocked(runAnalysis).mock.calls[0][0]).toMatchObject({ context: { projectName: "", primaryGoal: "", framework: "" } });

        await user.click(screen.getByRole("button", { name: "New analysis" }));
        await user.type(screen.getByLabelText("Project name"), "Temp");
        await user.upload(screen.getByLabelText("Choose source files"), createFile("main.py"));
        await user.click(screen.getByRole("button", { name: /analyze code/i }));
        await screen.findByTestId("results-page");
        await user.click(screen.getByRole("button", { name: "New analysis" }));

        expect(screen.getByLabelText("Project name")).toHaveValue("");
    });
});

describe("AnalysisFlow and the backend job", () => {
    interface Run {
        options: RunOptions;
        finish: (value: typeof RESULT) => void;
        fail: (error: Error) => void;
    }

    /** Every call to runAnalysis, held open so a test can report statuses and decide how it ends. */
    function holdRuns() {
        const runs: Run[] = [];
        jest.mocked(runAnalysis).mockImplementation(
            (_, options = {}) =>
                new Promise((resolve, reject) => {
                    runs.push({ options, finish: resolve as Run["finish"], fail: reject });
                }) as never
        );
        return runs;
    }

    /** A cancel request the test answers when it chooses. */
    function holdCancel() {
        let accept!: () => void;
        let refuse!: (error: Error) => void;
        jest.mocked(cancelAnalysisJob).mockReturnValue(
            new Promise((resolve, reject) => {
                accept = () => resolve({ ...RUNNING_JOB, status: "cancelled" });
                refuse = reject;
            })
        );
        return { accept: () => act(async () => accept()), refuse: (error: Error) => act(async () => refuse(error)) };
    }

    async function startRunning(user: ReturnType<typeof userEvent.setup>, runs: Run[]) {
        await submitFile(user);
        act(() => runs[runs.length - 1].options.onStatus!(RUNNING_JOB));
    }

    const cancelButton = () => screen.getByRole("button", { name: "Cancel analysis" });
    const setup = () => userEvent.setup({ applyAccept: false });

    it("shows the job's progress as it arrives", async () => {
        const runs = holdRuns();
        render(<AnalysisFlow />);

        await startRunning(setup(), runs);

        expect(screen.getByTestId("analysis-percent")).toHaveTextContent("35%");
    });

    it("cancels the job and waits for the backend before leaving", async () => {
        const user = setup();
        const runs = holdRuns();
        const answer = holdCancel();
        render(<AnalysisFlow />);
        await startRunning(user, runs);

        await user.click(cancelButton());

        expect(cancelAnalysisJob).toHaveBeenCalledWith("job-1");
        expect(screen.getByRole("button", { name: "Cancelling…" })).toBeDisabled();
        expect(runs[0].options.signal!.aborted).toBe(false);

        await answer.accept();

        expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
        expect(screen.getByText("main.py")).toBeInTheDocument();
        expect(runs[0].options.signal!.aborted).toBe(true);
        expect(runs[0].options.cancelOnAbort!()).toBe(false); // already cancelled; not asked twice
    });

    it("leaves for Input when a status check sees the cancellation first", async () => {
        const user = setup();
        const runs = holdRuns();
        holdCancel();
        render(<AnalysisFlow />);
        await startRunning(user, runs);
        await user.click(cancelButton());

        await act(async () => runs[0].fail(new AnalysisCancelledError()));

        expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
    });

    it("keeps following when it is too late to cancel, and shows the results", async () => {
        const user = setup();
        const runs = holdRuns();
        const answer = holdCancel();
        render(<AnalysisFlow />);
        await startRunning(user, runs);
        await user.click(cancelButton());

        await answer.refuse(new ApiError("finishing", 409, "analysis_finishing"));

        expect(screen.getByTestId("cancel-problem")).toHaveTextContent("too late to cancel");
        expect(cancelButton()).toBeDisabled();
        await act(async () => runs[0].finish(RESULT));
        expect(screen.getByTestId("results-page")).toBeInTheDocument();
    });

    it("says so and lets the user try again when the cancellation can't be sent", async () => {
        const user = setup();
        const runs = holdRuns();
        const answer = holdCancel();
        render(<AnalysisFlow />);
        await startRunning(user, runs);
        await user.click(cancelButton());

        await answer.refuse(new Error("offline"));

        expect(screen.getByTestId("analysis-page")).toBeInTheDocument();
        expect(screen.getByTestId("cancel-problem")).toHaveTextContent("still running");
        expect(runs[0].options.signal!.aborted).toBe(false);
        jest.mocked(cancelAnalysisJob).mockResolvedValue(RUNNING_JOB);
        await user.click(cancelButton());
        expect(await screen.findByTestId("new-analysis-page")).toBeInTheDocument();
    });

    it("leaves when the backend no longer has the job", async () => {
        const user = setup();
        const runs = holdRuns();
        jest.mocked(cancelAnalysisJob).mockRejectedValue(new ApiError("Analysis not found.", 404));
        render(<AnalysisFlow />);
        await startRunning(user, runs);

        await user.click(cancelButton());

        expect(await screen.findByTestId("new-analysis-page")).toBeInTheDocument();
    });

    it("ignores the cancel answer when the results arrived first", async () => {
        const user = setup();
        const runs = holdRuns();
        const answer = holdCancel();
        render(<AnalysisFlow />);
        await startRunning(user, runs);
        await user.click(cancelButton());

        await act(async () => runs[0].finish(RESULT));
        await answer.refuse(new ApiError("already completed", 409, "analysis_not_cancellable"));

        expect(screen.getByTestId("results-page")).toBeInTheDocument();
    });

    it("returns at once when there is no job id yet, and has the job cancelled when there is", async () => {
        const user = setup();
        const runs = holdRuns();
        render(<AnalysisFlow />);
        await submitFile(user);

        await user.click(cancelButton());

        expect(screen.getByTestId("new-analysis-page")).toBeInTheDocument();
        expect(runs[0].options.signal!.aborted).toBe(true);
        expect(runs[0].options.cancelOnAbort!()).toBe(true);
        // A new analysis can start right away, though the first request hasn't answered.
        await user.click(screen.getByRole("button", { name: /analyze code/i }));
        expect(runs).toHaveLength(2);
        await act(async () => runs[0].fail(new Error("late")));
        expect(screen.getByTestId("analysis-page")).toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it.each([
        ["a guest's analysis is cancelled", "signed-out" as const, true],
        ["a signed-in user's analysis keeps running", "signed-in" as const, false],
    ])("when the page is left, %s", async (_, status, cancels) => {
        const user = setup();
        const runs = holdRuns();
        const { unmount } = render(
            <MemoryRouter>
                <AuthContext.Provider value={{ ...SIGNED_OUT, configured: true, status }}>
                    <AnalysisFlow />
                </AuthContext.Provider>
            </MemoryRouter>
        );
        await startRunning(user, runs);

        unmount();

        expect(runs[0].options.signal!.aborted).toBe(true);
        expect(runs[0].options.cancelOnAbort!()).toBe(cancels);
    });

    it("shows why each file failed, and clears the old job when retrying", async () => {
        const user = setup();
        const runs = holdRuns();
        render(<AnalysisFlow />);
        await startRunning(user, runs);

        await act(async () =>
            runs[0].fail(
                new AnalysisFailedError({
                    code: "no_files_reviewed",
                    message: "None of the files could be reviewed.",
                    files: [
                        { path: "a.py", message: "One reason." },
                        { path: "b.py", message: "Another reason." },
                    ],
                })
            )
        );
        expect(screen.getByRole("alert")).toHaveTextContent("b.py: Another reason.");

        await user.click(screen.getByRole("button", { name: "Try again" }));

        expect(screen.queryByTestId("analysis-percent")).not.toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(cancelAnalysisJob).not.toHaveBeenCalled();
    });
});
