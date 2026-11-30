import type { SupportedLanguage } from "@/lib/languages";

/**
 * Discriminant for why a code snippet input is currently invalid.
 * `"empty"` covers both truly empty and whitespace-only code.
 */
export type CodeInputValidationError = "empty" | "language-required";

export interface CodeInputValidationResult {
    isValid: boolean;
    error: CodeInputValidationError | null;
    message: string | null;
}

const EMPTY_CODE_MESSAGE = "Paste code before starting an analysis.";
const LANGUAGE_REQUIRED_MESSAGE = "Select a language before starting an analysis.";

/**
 * Pure, framework-agnostic validation for the code snippet input, per the
 * "verify-code-snippet-ui" design skill's `validateSnippet()` guidance,
 * extended to also require a selected language. Never mutates `code` — it
 * only reports validation state.
 *
 * `language` accepts `null`/`undefined` (not just `SupportedLanguage`) so
 * this helper stays reusable by FE-04C's `validateAnalysisRequest()`, which
 * may not always have a language selected before this check runs.
 */
export function validateCodeInput(
    code: string,
    language: SupportedLanguage | null | undefined
): CodeInputValidationResult {
    if (!code.trim()) {
        return { isValid: false, error: "empty", message: EMPTY_CODE_MESSAGE };
    }

    if (!language) {
        return { isValid: false, error: "language-required", message: LANGUAGE_REQUIRED_MESSAGE };
    }

    return { isValid: true, error: null, message: null };
}
