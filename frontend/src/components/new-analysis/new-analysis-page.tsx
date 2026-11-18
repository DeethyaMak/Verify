import { useState } from "react";
import { getFileTypeLabel, type FileUploadValidation, type UploadLimits } from "@/components/code-file-upload/file-validation";
import { AnalysisInputWorkspace } from "@/components/new-analysis/analysis-input-workspace";
import { AnalysisPageHeader } from "@/components/new-analysis/analysis-page-header";
import { AnalysisSidebar } from "@/components/new-analysis/analysis-sidebar";
import { FlowContext } from "@/components/new-analysis/flow-context";
import { type AnalysisInputMethod } from "@/components/new-analysis/input-method-tabs";
import { NewAnalysisLayout } from "@/components/new-analysis/new-analysis-layout";
import type { AnalysisDraft } from "@/lib/analysis";
import { defaultLanguage, type SupportedLanguage } from "@/lib/languages";
import { EMPTY_PROJECT_CONTEXT, type ProjectContext } from "@/lib/project-context";
import { useReviewEstimate } from "@/lib/use-review-estimate";

/** Mirrors the backend's /review/project limits (MAX_PROJECT_FILES, MAX_FILE_BYTES, MAX_PROJECT_BYTES). */
const PROJECT_FILE_LIMITS: UploadLimits = { maxFiles: 10, maxFileBytes: 200 * 1024, maxBytes: 1024 * 1024 };

/** The draft's document ids, left out entirely when none are chosen so a normal analysis looks as it always did. */
function withDocuments(ids: string[]): { documentIds?: string[] } {
    return ids.length > 0 ? { documentIds: ids } : {};
}

export interface NewAnalysisPageProps {
    files?: File[];
    onFilesChange?: (files: File[]) => void;
    onFileValidationChange?: (validation: FileUploadValidation) => void;
    /** Called with the current input when the user starts an analysis. */
    onSubmit?: (draft: AnalysisDraft) => void;
    /** Disables repeat submission while the owning flow is handling a request. */
    isSubmitting?: boolean;
    /** Seeds the inputs, e.g. when returning from a later stage to edit or retry. */
    initialDraft?: AnalysisDraft;
}

/**
 * Input stage of the Input → Analysis → Results flow (FE-04A).
 *
 * Renders standalone with no dependency on AppShell or a router (see
 * FE-04A Scope Clarifications). It only collects input: submitting reports
 * an `AnalysisDraft` through `onSubmit`, and the parent decides what happens
 * next (see AnalysisFlow).
 *
 * Owns the active input method so AnalysisPageHeader's title/subtitle can
 * match the selected tab (see docs/issues/File Upload.png and Code
 * Snippet.png).
 *
 * Renders FlowContext above AnalysisPageHeader with currentStep="input"
 * (FE-04C).
 */
export function NewAnalysisPage({
    files: controlledFiles,
    onFilesChange,
    onFileValidationChange,
    onSubmit,
    isSubmitting = false,
    initialDraft,
}: NewAnalysisPageProps = {}) {
    const [inputMethod, setInputMethod] = useState<AnalysisInputMethod>(
        initialDraft?.source === "snippet" ? "snippet" : "upload"
    );
    const [internalFiles, setInternalFiles] = useState<File[]>(
        initialDraft?.source === "files" ? initialDraft.files : []
    );
    const files = controlledFiles ?? internalFiles;
    const [snippet, setSnippet] = useState(initialDraft?.source === "snippet" ? initialDraft.code : "");
    const [snippetLanguage, setSnippetLanguage] = useState<SupportedLanguage>(
        initialDraft?.source === "snippet" ? initialDraft.language : defaultLanguage
    );
    const [isSnippetValid, setIsSnippetValid] = useState(false);
    const [projectContext, setProjectContext] = useState<ProjectContext>(
        initialDraft?.context ?? EMPTY_PROJECT_CONTEXT
    );

    const [documentIds, setDocumentIds] = useState<string[]>(initialDraft?.documentIds ?? []);

    const isReady = inputMethod === "upload" ? files.length > 0 : isSnippetValid;

    // Unified file count used by the readiness card regardless of input method (FE-04F Revisit):
    // a validated snippet counts as a single "file" for the estimate/detail line.
    const fileCount = inputMethod === "upload" ? files.length : isSnippetValid ? 1 : 0;
    // Actual UTF-8 byte size (not snippet.length, which counts UTF-16 code units and undercounts
    // multi-byte characters) so the estimate's size input matches what the backend would receive.
    const totalBytes = inputMethod === "upload"
        ? files.reduce((sum, file) => sum + file.size, 0)
        : new TextEncoder().encode(snippet).length;
    const languages =
        inputMethod === "upload"
            ? Array.from(new Set(files.map((file) => getFileTypeLabel(file.name).toLowerCase())))
            : [snippetLanguage];
    const { label: estimateLabel, loading: isEstimating } = useReviewEstimate(
        { fileCount, totalBytes, languages, documentIds },
        isReady
    );

    const handleFilesChange = (nextFiles: File[]) => {
        setInternalFiles(nextFiles);
        onFilesChange?.(nextFiles);
    };

    const handleAnalyze = () => {
        if (!isReady || isSubmitting) {
            return;
        }

        onSubmit?.(
            inputMethod === "upload"
                ? { source: "files", files, context: projectContext, ...withDocuments(documentIds) }
                : { source: "snippet", code: snippet, language: snippetLanguage, context: projectContext, ...withDocuments(documentIds) }
        );
    };

    return (
        <div
            data-testid="new-analysis-page"
            className="flex flex-col gap-6 overflow-x-hidden px-4 py-6 sm:px-6 sm:py-8"
        >
            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
                <FlowContext currentStep="input" />
                <AnalysisPageHeader inputMethod={inputMethod} />
                <NewAnalysisLayout
                    workspace={
                        <AnalysisInputWorkspace
                            inputMethod={inputMethod}
                            onInputMethodChange={setInputMethod}
                            files={files}
                            onFilesChange={handleFilesChange}
                            onFileValidationChange={onFileValidationChange}
                            fileLimits={PROJECT_FILE_LIMITS}
                            snippet={snippet}
                            onSnippetChange={setSnippet}
                            snippetLanguage={snippetLanguage}
                            onSnippetLanguageChange={setSnippetLanguage}
                            onSnippetValidationChange={(validation) => setIsSnippetValid(validation.isValid)}
                        />
                    }
                    sidebar={
                        <AnalysisSidebar
                            inputMethod={inputMethod}
                            isReady={isReady}
                            fileCount={fileCount}
                            estimateLabel={estimateLabel}
                            isEstimating={isEstimating}
                            isSubmitting={isSubmitting}
                            onAnalyze={handleAnalyze}
                            projectContext={projectContext}
                            onProjectContextChange={setProjectContext}
                            documentIds={documentIds}
                            onDocumentIdsChange={setDocumentIds}
                        />
                    }
                />
            </div>
        </div>
    );
}
