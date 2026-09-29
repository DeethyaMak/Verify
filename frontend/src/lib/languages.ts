/**
 * Authoritative supported-language list and default, per the "verify-code-snippet-ui"
 * design skill (.github/skills/SKILL.md) — the single source of truth for
 * `LanguageSelector` and any component that needs a language default.
 */
export type SupportedLanguage = "typescript" | "javascript" | "python" | "java";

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
] satisfies ReadonlyArray<{
    value: SupportedLanguage;
    label: string;
    extension: string;
}>;

export const defaultLanguage: SupportedLanguage = "typescript";
