import type { AnalysisInputMethod } from "@/components/new-analysis/input-method-tabs";
import { PrivacyBadge } from "@/components/new-analysis/privacy-badge";

export interface AnalysisPageHeaderProps {
    /** Active input method; selects which title/subtitle copy to show (see docs/issues/File Upload.png and Code Snippet.png). Defaults to "upload". */
    inputMethod?: AnalysisInputMethod;
}

const HEADER_COPY: Record<AnalysisInputMethod, { title: string; subtitle: string }> = {
    upload: {
        title: "Start a new analysis",
        subtitle:
            "Upload source files or paste a focused snippet. Verify will map risks, quality signals, and standards without changing your code.",
    },
    snippet: {
        title: "Analyze a code snippet",
        subtitle: "Paste a focused function or module for a fast, context-aware audit before you commit.",
    },
};

export function AnalysisPageHeader({ inputMethod = "upload" }: AnalysisPageHeaderProps) {
    const { title, subtitle } = HEADER_COPY[inputMethod];

    return (
        <header
            data-testid="analysis-page-header"
            className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6"
        >
            <div className="flex flex-col gap-2">
                <h1 className="font-sans text-[30px] font-normal leading-tight text-foreground">
                    {title}
                </h1>
                <p className="font-sans text-sm font-normal text-subtle">{subtitle}</p>
            </div>
            <PrivacyBadge />
        </header>
    );
}
