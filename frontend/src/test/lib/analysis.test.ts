import { describeDraft, runAnalysis, severityCounts, SNIPPET_LABEL } from "@/lib/analysis";
import { reviewProject, reviewSnippet } from "@/lib/api";
import { EMPTY_PROJECT_CONTEXT } from "@/lib/project-context";

jest.mock("@/lib/api", () => ({
    reviewProject: jest.fn(),
    reviewSnippet: jest.fn(),
}));

describe("runAnalysis", () => {
    it("sends file drafts to the project endpoint and returns its result unchanged", async () => {
        const result = { files: [] };
        jest.mocked(reviewProject).mockResolvedValue(result);
        const files = [new File(["x"], "a.py")];
        const signal = new AbortController().signal;

        await expect(
            runAnalysis({ source: "files", files, context: EMPTY_PROJECT_CONTEXT }, signal)
        ).resolves.toBe(result);

        expect(reviewProject).toHaveBeenCalledWith(files, signal, EMPTY_PROJECT_CONTEXT, undefined);
    });

    it("wraps a snippet review as a single-file project result", async () => {
        const issues = [{ line: 1, category: "naming", severity: "info" as const, message: "m", suggestion: null }];
        jest.mocked(reviewSnippet).mockResolvedValue({ issues, summary: "Short." });

        const result = await runAnalysis({
            source: "snippet",
            code: "x = 1",
            language: "python",
            context: EMPTY_PROJECT_CONTEXT,
        });

        expect(reviewSnippet).toHaveBeenCalledWith("x = 1", "python", undefined, EMPTY_PROJECT_CONTEXT, undefined);
        expect(result).toEqual({
            files: [{ path: SNIPPET_LABEL, language: "python", status: "ok", error: null, summary: "Short.", issues }],
        });
    });
});

describe("runAnalysis analysis id", () => {
    it("keeps the id a pasted snippet was saved under, so its report can be exported", async () => {
        jest.mocked(reviewSnippet).mockResolvedValue({ issues: [], summary: "ok", analysis_id: "an-7" });

        const result = await runAnalysis({ source: "snippet", code: "x = 1", language: "python", context: EMPTY_PROJECT_CONTEXT });

        expect(result.analysis_id).toBe("an-7");
    });
});

describe("runAnalysis project context", () => {
    const context = { projectName: "Auth Service", primaryGoal: "Security", framework: "FastAPI" };

    it("passes the context to the project endpoint for file drafts", async () => {
        jest.mocked(reviewProject).mockResolvedValue({ files: [] });
        const files = [new File(["x"], "a.py")];

        await runAnalysis({ source: "files", files, context });

        expect(reviewProject).toHaveBeenCalledWith(files, undefined, context, undefined);
    });

    it("passes the context to the snippet endpoint for snippet drafts", async () => {
        jest.mocked(reviewSnippet).mockResolvedValue({ issues: [], summary: "ok" });

        await runAnalysis({ source: "snippet", code: "x = 1", language: "python", context });

        expect(reviewSnippet).toHaveBeenCalledWith("x = 1", "python", undefined, context, undefined);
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

describe("runAnalysis documents", () => {
    const context = { projectName: "", primaryGoal: "", framework: "" };
    const reference = {
        documents: [{ id: "d1", name: "Team standards", kind: "standards" as const, chars_used: 10, chars_total: 10 }],
        truncated: false,
    };

    it("passes the chosen document ids on, for files and for snippets", async () => {
        jest.mocked(reviewProject).mockResolvedValue({ files: [] });
        jest.mocked(reviewSnippet).mockResolvedValue({ issues: [], summary: "ok" });
        const files = [new File(["x"], "a.py")];

        await runAnalysis({ source: "files", files, context, documentIds: ["d1"] });
        await runAnalysis({ source: "snippet", code: "x = 1", language: "python", context, documentIds: ["d1"] });

        expect(reviewProject).toHaveBeenLastCalledWith(files, undefined, context, ["d1"]);
        expect(reviewSnippet).toHaveBeenLastCalledWith("x = 1", "python", undefined, context, ["d1"]);
    });

    it("keeps which documents a pasted snippet was judged against", async () => {
        jest.mocked(reviewSnippet).mockResolvedValue({ issues: [], summary: "ok", reference });

        const result = await runAnalysis({ source: "snippet", code: "x = 1", language: "python", context, documentIds: ["d1"] });

        expect(result.reference).toEqual(reference);
    });
});
