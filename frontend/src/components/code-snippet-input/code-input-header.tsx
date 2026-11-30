import { FileNameDisplay } from "@/components/code-snippet-input/file-name-display";
import { FormatCodeButton } from "@/components/code-snippet-input/format-code-button";
import { LanguageSelector } from "@/components/code-snippet-input/language-selector";
import type { SupportedLanguage } from "@/lib/languages";

export interface CodeInputHeaderProps {
    fileName: string;
    language: SupportedLanguage;
    onLanguageChange: (language: SupportedLanguage) => void;
    onFormat: () => void;
    isFormatting?: boolean;
    formatDisabled?: boolean;
    /** Disables the language selector and format action, e.g. for the disabled/loading interaction states. */
    controlsDisabled?: boolean;
    /** Hides the file name's status dot once the snippet has been analyzed. */
    isAnalyzed?: boolean;
    /** Shows the file name's status dot in the destructive color when the current input is invalid. */
    hasError?: boolean;
}

export function CodeInputHeader({
    fileName,
    language,
    onLanguageChange,
    onFormat,
    isFormatting,
    formatDisabled,
    controlsDisabled,
    isAnalyzed,
    hasError,
}: CodeInputHeaderProps) {
    return (
        <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-raised px-3 py-2">
            <FileNameDisplay
                fileName={fileName}
                className="max-w-[55%]"
                status={isAnalyzed ? undefined : hasError ? "error" : "pending"}
            />
            <div className="ml-auto flex items-center gap-2">
                <LanguageSelector value={language} onChange={onLanguageChange} disabled={controlsDisabled} />
                <FormatCodeButton
                    onClick={onFormat}
                    disabled={controlsDisabled || formatDisabled}
                    isLoading={isFormatting}
                />
            </div>
        </div>
    );
}
