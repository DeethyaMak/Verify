import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { isSupportedLanguage, LANGUAGE_OPTIONS, type SupportedLanguage } from "@/lib/languages";

export interface LanguageOptionProps {
    option: (typeof LANGUAGE_OPTIONS)[number];
}

/** Presents a single supported language choice inside a LanguageSelector. */
export function LanguageOption({ option }: LanguageOptionProps) {
    return <option value={option.value}>{option.label}</option>;
}

export interface LanguageSelectorProps {
    value: SupportedLanguage;
    onChange: (language: SupportedLanguage) => void;
    disabled?: boolean;
    className?: string;
}

/**
 * Compact language dropdown for the editor toolbar, matching the
 * `TypeScript ⌄` control in docs/issues/Code Snippet.png and the
 * `LanguageSelector` spec in .github/skills/SKILL.md. Purely a UI concern —
 * it only reports the selected `SupportedLanguage` to the parent and never
 * touches analyzer or backend logic.
 */
export function LanguageSelector({ value, onChange, disabled, className }: LanguageSelectorProps) {
    return (
        <div className={cn("relative inline-flex items-center", className)}>
            <select
                aria-label="Language"
                value={value}
                disabled={disabled}
                onChange={(event) => {
                    const nextValue = event.target.value;
                    if (isSupportedLanguage(nextValue)) {
                        onChange(nextValue);
                    }
                }}
                className="h-8 appearance-none rounded-md border border-line bg-surface-raised pl-3 pr-7 font-mono text-xs font-medium text-brand-cool outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
            >
                {LANGUAGE_OPTIONS.map((option) => (
                    <LanguageOption key={option.value} option={option} />
                ))}
            </select>
            <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle"
            />
        </div>
    );
}
