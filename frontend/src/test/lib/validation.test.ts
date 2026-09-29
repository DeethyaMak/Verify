import { validateCodeInput } from "@/lib/validation";

/**
 * TDD tests for validateCodeInput (FE-02C, subtask 1).
 * Pure, framework-agnostic helper that determines whether the current
 * snippet + language input is valid. Written before implementation —
 * expected to fail (red) until src/lib/validation.ts exists.
 */
describe("validateCodeInput", () => {
    it("given empty code, when validated, then it returns an error indicating code is required", () => {
        const result = validateCodeInput("", "typescript");

        expect(result.isValid).toBe(false);
        expect(result.error).toBe("empty");
        expect(result.message).toBe("Paste code before starting an analysis.");
    });

    it("given whitespace-only code, when validated, then it is treated as invalid, same as empty code", () => {
        const result = validateCodeInput("   \n\t  ", "typescript");

        expect(result.isValid).toBe(false);
        expect(result.error).toBe("empty");
        expect(result.message).toBe("Paste code before starting an analysis.");
    });

    it("given valid code but no language selected (undefined), when validated, then it returns a language-required error", () => {
        const result = validateCodeInput("const x = 1;", undefined);

        expect(result.isValid).toBe(false);
        expect(result.error).toBe("language-required");
        expect(result.message).toBe("Select a language before starting an analysis.");
    });

    it("given valid code but no language selected (null), when validated, then it returns a language-required error", () => {
        const result = validateCodeInput("const x = 1;", null);

        expect(result.isValid).toBe(false);
        expect(result.error).toBe("language-required");
        expect(result.message).toBe("Select a language before starting an analysis.");
    });

    it("given valid non-empty code and a selected language, when validated, then no error is returned", () => {
        const result = validateCodeInput("const x = 1;", "typescript");

        expect(result.isValid).toBe(true);
        expect(result.error).toBeNull();
        expect(result.message).toBeNull();
    });

    it("given empty code and no language, when validated, then the empty-code error takes precedence", () => {
        const result = validateCodeInput("", undefined);

        expect(result.isValid).toBe(false);
        expect(result.error).toBe("empty");
    });
});
