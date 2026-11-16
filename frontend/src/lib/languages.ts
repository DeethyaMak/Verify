/**
 * Authoritative supported-language list and default, per the "verify-code-snippet-ui"
 * design skill (.github/skills/SKILL.md) — the single source of truth for
 * `LanguageSelector` and any component that needs a language default.
 */
export type SupportedLanguage = "typescript" | "javascript" | "python" | "java" | "cpp" | "sql";

export const LANGUAGE_OPTIONS = [
    {
        value: "typescript",
        label: "TypeScript",
        extension: "ts",
    },
    {
        value: "javascript",
        label: "JavaScript",
        extension: "js",
    },
    {
        value: "python",
        label: "Python",
        extension: "py",
    },
    {
        value: "java",
        label: "Java",
        extension: "java",
    },
    {
        value: "cpp",
        label: "C++",
        extension: "cpp",
    },
    {
        value: "sql",
        label: "SQL",
        extension: "sql",
    },
] satisfies ReadonlyArray<{
    value: SupportedLanguage;
    label: string;
    extension: string;
}>;

export const defaultLanguage: SupportedLanguage = "typescript";

export function getDefaultFileName(language: SupportedLanguage): string {
    const defaultNames: Record<SupportedLanguage, string> = {
        typescript: "snippet.ts",
        javascript: "snippet.js",
        python: "snippet.py",
        java: "Snippet.java",
        cpp: "snippet.cpp",
        sql: "snippet.sql",
    };

    return defaultNames[language];
}

const SUPPORTED_LANGUAGE_VALUES: ReadonlySet<string> = new Set(
    LANGUAGE_OPTIONS.map((option) => option.value)
);

/**
 * Runtime guard that narrows an arbitrary string (e.g. from a native
 * `<select>` change event) to `SupportedLanguage`, rejecting any value not
 * present in `LANGUAGE_OPTIONS`.
 */
export function isSupportedLanguage(value: string): value is SupportedLanguage {
    return SUPPORTED_LANGUAGE_VALUES.has(value);
}