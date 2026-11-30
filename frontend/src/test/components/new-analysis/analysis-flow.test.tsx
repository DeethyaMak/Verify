import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AnalysisFlow } from "@/components/new-analysis/analysis-flow";
import { runAnalysis } from "@/lib/analysis";
import { ApiError } from "@/lib/api";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";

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
            expect.any(AbortSignal)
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
            expect.any(AbortSignal)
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
