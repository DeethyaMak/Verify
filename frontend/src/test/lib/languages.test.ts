import { isSupportedLanguage, LANGUAGE_OPTIONS, type SupportedLanguage } from "@/lib/languages";

/**
 * TDD tests for the shared SupportedLanguage contract (FE-02B, subtask 1).
 * Written before implementation — `isSupportedLanguage` does not exist yet,
 * so this suite is expected to fail (red) until it is added to
 * src/lib/languages.ts.
 */
describe("SupportedLanguage contract", () => {
    it("given each value in LANGUAGE_OPTIONS, when checked, then isSupportedLanguage returns true", () => {
        for (const option of LANGUAGE_OPTIONS) {
            expect(isSupportedLanguage(option.value)).toBe(true);
        }
    });

    it("given an arbitrary unsupported string, when checked, then isSupportedLanguage returns false", () => {
        expect(isSupportedLanguage("cobol")).toBe(false);
        expect(isSupportedLanguage("")).toBe(false);
        expect(isSupportedLanguage("Python")).toBe(false);
    });

    it("given a value guarded by isSupportedLanguage, when narrowed, then it is usable as SupportedLanguage", () => {
        const value: string = "python";

        if (isSupportedLanguage(value)) {
            const narrowed: SupportedLanguage = value;
            expect(narrowed).toBe("python");
        } else {
            throw new Error("expected 'python' to be a supported language");
        }
    });
});
