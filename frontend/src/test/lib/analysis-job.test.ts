import { runAnalysis } from "@/lib/analysis";
import {
    AnalysisCancelledError,
    AnalysisFailedError,
    FIRST_POLL_MS,
    followJob,
    LOST_MESSAGE,
    MAX_FAILED_CHECKS,
    POLL_MS,
    visibleStages,
} from "@/lib/analysis-job";
import { ApiError, cancelAnalysisJob, getAnalysisJob, getAnalysisJobResult, startProjectJob, type AnalysisJob } from "@/lib/api";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { jobStages, jobStatus, RUNNING_JOB } from "../fixtures/jobs";

jest.mock("@/lib/api", () => ({
    ...jest.requireActual("@/lib/api"),
    startProjectJob: jest.fn(),
    getAnalysisJob: jest.fn(),
    getAnalysisJobResult: jest.fn(),
    cancelAnalysisJob: jest.fn(),
}));

const status = jest.mocked(getAnalysisJob);
const results = jest.mocked(getAnalysisJobResult);
const start = jest.mocked(startProjectJob);
const cancel = jest.mocked(cancelAnalysisJob);

const QUEUED = jobStatus();
const DONE = jobStatus({ status: "completed", progressPercent: 100 });
const RESULT = { files: [] };
const DRAFT = { source: "files" as const, files: [new File(["x"], "a.py")], context: EMPTY_PROJECT_CONTEXT };

/** Lets timers and the promises waiting on them run. */
const advance = (ms: number) => jest.advanceTimersByTimeAsync(ms);

/** Settles into a value the test can look at, so a rejection is never left unhandled while time is advanced. */
function outcome<T>(promise: Promise<T>) {
    return promise.then(
        (value) => ({ value, error: undefined }),
        (error: Error) => ({ value: undefined, error })
    );
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    results.mockResolvedValue(RESULT);
    cancel.mockResolvedValue(jobStatus({ status: "cancelled" }));
});

afterEach(() => {
    jest.useRealTimers();
});

describe("followJob", () => {
    it("checks until the job completes, reporting every status, then fetches the results", async () => {
        status.mockResolvedValueOnce(RUNNING_JOB).mockResolvedValueOnce(DONE);
        const seen: AnalysisJob[] = [];

        const done = outcome(followJob(QUEUED, { onStatus: (job) => seen.push(job) }));

        expect(seen).toEqual([QUEUED]);
        await advance(FIRST_POLL_MS - 1);
        expect(status).not.toHaveBeenCalled();
        await advance(1);
        expect(seen).toEqual([QUEUED, RUNNING_JOB]);
        expect(results).not.toHaveBeenCalled();
        await advance(POLL_MS);

        expect((await done).value).toBe(RESULT);
        expect(seen).toEqual([QUEUED, RUNNING_JOB, DONE]);
        expect(status).toHaveBeenCalledTimes(2);
    });

    it("rejects with the backend's reason, and each file's, when the job fails", async () => {
        const files = [{ path: "a.py", message: "The review failed." }];
        status.mockResolvedValue(
            jobStatus({ status: "failed", error: { code: "no_files_reviewed", message: "None could be reviewed.", files } })
        );

        const done = outcome(followJob(QUEUED));
        await advance(FIRST_POLL_MS);

        const { error } = await done;
        expect(error).toBeInstanceOf(AnalysisFailedError);
        expect(error?.message).toBe("None could be reviewed.");
        expect((error as AnalysisFailedError).files).toEqual(files);
        expect(results).not.toHaveBeenCalled();
    });

    it("rejects when the job was cancelled", async () => {
        status.mockResolvedValue(jobStatus({ status: "cancelled" }));

        const done = outcome(followJob(QUEUED));
        await advance(FIRST_POLL_MS);

        expect((await done).error).toBeInstanceOf(AnalysisCancelledError);
    });

    it("rides out checks that fail for a while", async () => {
        status
            .mockRejectedValueOnce(new Error("Could not reach the analysis server."))
            .mockRejectedValueOnce(new ApiError("Bad gateway", 502))
            .mockResolvedValue(DONE);

        const done = outcome(followJob(QUEUED));
        await advance(FIRST_POLL_MS + 2 * POLL_MS);

        expect((await done).value).toBe(RESULT);
    });

    it("gives up after several failed checks in a row", async () => {
        status.mockRejectedValue(new Error("Could not reach the analysis server."));

        const done = outcome(followJob(QUEUED));
        await advance(FIRST_POLL_MS + MAX_FAILED_CHECKS * POLL_MS);

        expect((await done).error?.message).toBe("Could not reach the analysis server.");
        expect(status).toHaveBeenCalledTimes(MAX_FAILED_CHECKS);
    });

    it("counts only failures in a row", async () => {
        for (let round = 0; round < 3; round++) {
            for (let failed = 0; failed < MAX_FAILED_CHECKS - 1; failed++) status.mockRejectedValueOnce(new Error("offline"));
            status.mockResolvedValueOnce(RUNNING_JOB);
        }
        status.mockResolvedValue(DONE);

        const done = outcome(followJob(QUEUED));
        await advance(60_000);

        expect((await done).value).toBe(RESULT);
    });

    it("explains a job the server no longer has, without retrying", async () => {
        status.mockRejectedValue(new ApiError("Analysis not found.", 404));

        const done = outcome(followJob(QUEUED));
        await advance(FIRST_POLL_MS);

        expect((await done).error?.message).toBe(LOST_MESSAGE);
        expect(status).toHaveBeenCalledTimes(1);
    });

    it("does not retry a refusal, such as an expired sign-in", async () => {
        status.mockRejectedValue(new ApiError("Sign in to continue.", 401));

        const done = outcome(followJob(QUEUED));
        await advance(FIRST_POLL_MS);

        expect((await done).error?.message).toBe("Sign in to continue.");
        expect(status).toHaveBeenCalledTimes(1);
    });

    it("stops checking as soon as it is aborted", async () => {
        status.mockResolvedValue(RUNNING_JOB);
        const controller = new AbortController();

        const done = outcome(followJob(QUEUED, { signal: controller.signal }));
        await advance(FIRST_POLL_MS);
        controller.abort();
        await advance(10 * POLL_MS);

        expect((await done).error?.name).toBe("AbortError");
        expect(status).toHaveBeenCalledTimes(1);
    });
});

describe("runAnalysis and the backend job", () => {
    beforeEach(() => {
        start.mockResolvedValue(QUEUED);
        status.mockResolvedValue(RUNNING_JOB);
    });

    async function abandonWhileRunning(cancelOnAbort?: () => boolean) {
        const controller = new AbortController();
        const done = outcome(runAnalysis(DRAFT, { signal: controller.signal, cancelOnAbort }));
        await advance(FIRST_POLL_MS);
        controller.abort();
        await advance(POLL_MS);
        return done;
    }

    it("leaves the job running when it stops watching, unless asked to cancel it", async () => {
        await abandonWhileRunning();
        await abandonWhileRunning(() => false);

        expect(cancel).not.toHaveBeenCalled();
    });

    it("cancels the job when it stops watching and is asked to", async () => {
        await abandonWhileRunning(() => true);

        expect(cancel).toHaveBeenCalledTimes(1);
        expect(cancel).toHaveBeenCalledWith("job-1");
    });

    it("cancels a job that was abandoned before the backend had said what its id is", async () => {
        let answer!: (job: AnalysisJob) => void;
        start.mockReturnValue(new Promise((resolve) => (answer = resolve)));
        const controller = new AbortController();
        const done = outcome(runAnalysis(DRAFT, { signal: controller.signal, cancelOnAbort: () => true }));

        controller.abort();
        expect(cancel).not.toHaveBeenCalled(); // there is no id yet
        answer(QUEUED);

        expect((await done).error?.name).toBe("AbortError");
        expect(cancel).toHaveBeenCalledWith("job-1");
        expect(status).not.toHaveBeenCalled();
    });

    it("starts nothing when already aborted", async () => {
        const controller = new AbortController();
        controller.abort();

        await expect(runAnalysis(DRAFT, { signal: controller.signal })).rejects.toThrow();

        expect(start).not.toHaveBeenCalled();
    });

    it("does not cancel anything after the job has completed", async () => {
        status.mockResolvedValue(DONE);
        const controller = new AbortController();
        const done = outcome(runAnalysis(DRAFT, { signal: controller.signal, cancelOnAbort: () => true }));
        await advance(FIRST_POLL_MS);
        await done;

        controller.abort();

        expect(cancel).not.toHaveBeenCalled();
    });

    it("stops a job it has to give up on, so trying again doesn't run it twice", async () => {
        status.mockRejectedValue(new Error("offline"));
        cancel.mockRejectedValue(new Error("offline")); // best effort: this must not replace the real error

        const done = outcome(runAnalysis(DRAFT));
        await advance(FIRST_POLL_MS + MAX_FAILED_CHECKS * POLL_MS);

        expect((await done).error?.message).toBe("offline");
        expect(cancel).toHaveBeenCalledWith("job-1");
    });

    it.each([
        ["failed", jobStatus({ status: "failed" })],
        ["was lost by the server", new ApiError("Analysis not found.", 404)],
    ])("has nothing to stop when the job %s", async (_, answer) => {
        if (answer instanceof Error) status.mockRejectedValue(answer);
        else status.mockResolvedValue(answer);

        const done = outcome(runAnalysis(DRAFT));
        await advance(FIRST_POLL_MS);

        expect((await done).error).toBeDefined();
        expect(cancel).not.toHaveBeenCalled();
    });

    it("passes a refusal to start straight on", async () => {
        const refused = new ApiError("You've used all your free analyses.", 403, "guest_limit_reached");
        start.mockRejectedValue(refused);

        await expect(runAnalysis(DRAFT)).rejects.toBe(refused);

        expect(cancel).not.toHaveBeenCalled();
    });
});

describe("visibleStages", () => {
    const names = (job: AnalysisJob, source: "files" | "snippet", signedIn: boolean) =>
        visibleStages(job, { source, signedIn }).map((stage) => stage.id);

    it("shows every step of a signed-in user's file analysis", () => {
        expect(names(QUEUED, "files", true)).toEqual(["parsing", "relationships", "file_review", "project_review", "saving"]);
    });

    it("leaves out saving for a guest, and the several-file steps for a snippet", () => {
        expect(names(QUEUED, "files", false)).toEqual(["parsing", "relationships", "file_review", "project_review"]);
        expect(names(QUEUED, "snippet", true)).toEqual(["parsing", "file_review", "saving"]);
    });

    it("leaves out whatever the backend skipped", () => {
        const job = jobStatus({ stages: jobStages({ parsing: "completed", relationships: "skipped", saving: "skipped" }) });

        expect(names(job, "files", true)).toEqual(["parsing", "file_review", "project_review"]);
    });

    it("shows a very quick stage as under a tenth of a second, not as zero", () => {
        const job = jobStatus({ stages: [{ id: "parsing", name: "Reading files", status: "completed", durationMs: 2 }] });

        expect(visibleStages(job, { source: "files", signedIn: false })[0].duration).toBe("<0.1s");
    });

    it("gives completed stages a duration to show", () => {
        const [parsing, , review] = visibleStages(RUNNING_JOB, { source: "files", signedIn: false });

        expect(parsing).toEqual({ id: "parsing", name: "Reading files", status: "completed", duration: "1.2s" });
        expect(review).toEqual({ id: "file_review", name: "Reviewing files", status: "running", duration: undefined });
    });
});
