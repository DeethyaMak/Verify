import { describeDraft, runAnalysis, severityCounts, SNIPPET_LABEL } from "@/lib/analysis";
import { getAnalysisJobResult, startProjectJob, startSnippetJob } from "@/lib/api";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";
import { jobStatus } from "../fixtures/jobs";

jest.mock("@/lib/api", () => ({
    ...jest.requireActual("@/lib/api"),
    startProjectJob: jest.fn(),
    startSnippetJob: jest.fn(),
    getAnalysisJob: jest.fn(),
    getAnalysisJobResult: jest.fn(),
    cancelAnalysisJob: jest.fn(),
}));

beforeEach(() => {
    jest.clearAllMocks();
    // Both kinds of start answer with a job that has already finished, so there is nothing to wait for.
    jest.mocked(startProjectJob).mockResolvedValue(jobStatus({ status: "completed" }));
    jest.mocked(startSnippetJob).mockResolvedValue(jobStatus({ status: "completed" }));
    jest.mocked(getAnalysisJobResult).mockResolvedValue({ files: [] });
});

describe("runAnalysis", () => {
    it("starts a project job for file drafts and returns its result unchanged", async () => {
        const result = { files: [] };
        jest.mocked(getAnalysisJobResult).mockResolvedValue(result);
        const files = [new File(["x"], "a.py")];

        await expect(runAnalysis({ source: "files", files, context: EMPTY_PROJECT_CONTEXT })).resolves.toBe(result);

        expect(startProjectJob).toHaveBeenCalledWith(files, EMPTY_PROJECT_CONTEXT, undefined);
        expect(getAnalysisJobResult).toHaveBeenCalledWith("job-1", undefined);
    });

    it("starts a snippet job for a pasted snippet and keeps the label and saved id the backend gives it", async () => {
        const result = {
            files: [{ path: SNIPPET_LABEL, language: "python", status: "ok" as const, error: null, summary: "Short.", issues: [] }],
            analysis_id: "job-1",
        };
        jest.mocked(getAnalysisJobResult).mockResolvedValue(result);

        await expect(
            runAnalysis({ source: "snippet", code: "x = 1", language: "python", context: EMPTY_PROJECT_CONTEXT })
        ).resolves.toEqual(result);

        expect(startSnippetJob).toHaveBeenCalledWith("x = 1", "python", EMPTY_PROJECT_CONTEXT, undefined);
        expect(startProjectJob).not.toHaveBeenCalled();
    });
});

describe("runAnalysis project context and documents", () => {
    const context = { projectName: "Auth Service", primaryGoal: "Security", framework: "FastAPI" };

    it("passes the context and the chosen document ids on, for files and for snippets", async () => {
        const files = [new File(["x"], "a.py")];

        await runAnalysis({ source: "files", files, context, documentIds: ["d1"] });
        await runAnalysis({ source: "snippet", code: "x = 1", language: "python", context, documentIds: ["d1"] });

        expect(startProjectJob).toHaveBeenLastCalledWith(files, context, ["d1"]);
        expect(startSnippetJob).toHaveBeenLastCalledWith("x = 1", "python", context, ["d1"]);
    });
});

describe("describeDraft", () => {
    it("describes a snippet by line count and language", () => {
        expect(
            describeDraft({ source: "snippet", code: "a\nb", language: "python", context: EMPTY_PROJECT_CONTEXT })
        ).toBe("Pasted snippet · 2 lines · Python");
    });

    it("describes one file by name and size, several files by count", () => {
        expect(
            describeDraft({ source: "files", files: [new File(["12345"], "a.py")], context: EMPTY_PROJECT_CONTEXT })
        ).toBe("a.py · 5 B");
        expect(
            describeDraft({
                source: "files",
                files: [new File(["x"], "a.py"), new File(["y"], "b.py")],
                context: EMPTY_PROJECT_CONTEXT,
            })
        ).toBe("2 files");
    });
});

/**
 * FE-05D Subtask 4: severity counts for the Results Severity Summary, from
 * the real project-wide stats when a project pass ran, otherwise counted
 * from per-file issues. Never fabricates a severity that isn't present.
 */
describe("severityCounts", () => {
    it("uses the real project-wide breakdown when available", () => {
        expect(
            severityCounts({
                files: [],
                project: {
                    summary: null,
                    stats: {
                        total_files: 3,
                        failed_files: 0,
                        total_issues: 24,
                        issues_by_severity: { error: 4, warning: 10, info: 10 },
                        issues_by_category: {},
                    },
                    issues: [],
                },
            })
        ).toEqual({ error: 4, warning: 10, info: 10 });
    });

    it("defaults a missing severity in the project breakdown to 0", () => {
        expect(
            severityCounts({
                files: [],
                project: {
                    summary: null,
                    stats: {
                        total_files: 1,
                        failed_files: 0,
                        total_issues: 2,
                        issues_by_severity: { error: 2 },
                        issues_by_category: {},
                    },
                    issues: [],
                },
            })
        ).toEqual({ error: 2, warning: 0, info: 0 });
    });

    it("falls back to counting per-file issues when there is no project-level findings data", () => {
        expect(
            severityCounts({
                files: [
                    {
                        path: "a.py",
                        language: "python",
                        status: "ok",
                        error: null,
                        summary: "",
                        issues: [
                            { line: 1, category: "naming", severity: "error", message: "m", suggestion: null },
                            { line: 2, category: "naming", severity: "warning", message: "m", suggestion: null },
                        ],
                    },
                    {
                        path: "b.py",
                        language: "python",
                        status: "ok",
                        error: null,
                        summary: "",
                        issues: [{ line: 1, category: "naming", severity: "warning", message: "m", suggestion: null }],
                    },
                ],
            })
        ).toEqual({ error: 1, warning: 2, info: 0 });
    });
});
