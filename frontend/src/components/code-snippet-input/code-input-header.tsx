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
}

export function CodeInputHeader({
    fileName,
    language,
    onLanguageChange,
    onFormat,
    isFormatting,
    formatDisabled,
}: CodeInputHeaderProps) {
    return (
        <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-raised px-3 py-2">
            <FileNameDisplay fileName={fileName} className="max-w-[55%]" />
            <div className="ml-auto flex items-center gap-2">
                <FormatCodeButton
                    onClick={onFormat}
                    disabled={formatDisabled}
                    isLoading={isFormatting}
                />
                <LanguageSelector value={language} onChange={onLanguageChange} />
            </div>
        </div>
    );
}
