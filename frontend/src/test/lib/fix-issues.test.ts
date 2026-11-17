import { issuesToFix } from "@/lib/fix-issues";
import type { FileReview } from "@/lib/api";

const review = (overrides: Partial<FileReview> & { path: string }): FileReview => ({
    language: "sql",
    status: "ok",
    error: null,
    summary: "s",
    issues: [],
    ...overrides,
});
const issue = (line: number) => ({ line, category: "logic", severity: "error" as const, message: `m${line}`, suggestion: null });

describe("issuesToFix", () => {
    it("names every finding by file, line, category and message", () => {
        const result = { files: [review({ path: "a.sql", issues: [issue(3), issue(9)] }), review({ path: "b.sql", issues: [issue(1)] })] };

        expect(issuesToFix(result)).toEqual([
            { path: "a.sql", line: 3, category: "logic", message: "m3" },
            { path: "a.sql", line: 9, category: "logic", message: "m9" },
            { path: "b.sql", line: 1, category: "logic", message: "m1" },
        ]);
    });

    it("uses the saved file's path when one is given", () => {
        const result = { files: [review({ path: "Pasted snippet", issues: [issue(2)] })] };

        expect(issuesToFix(result, () => "snippet.sql")[0].path).toBe("snippet.sql");
    });

    it("skips files that failed to review, and returns nothing for a clean file", () => {
        const result = { files: [review({ path: "bad.sql", status: "error", error: "x", issues: [issue(1)] }), review({ path: "clean.sql" })] };

        expect(issuesToFix(result)).toEqual([]);
    });
});
