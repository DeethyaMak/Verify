import { useState } from "react";
import type { FileUploadValidation } from "@/components/code-file-upload/file-validation";
import { AnalysisInputWorkspace } from "@/components/new-analysis/analysis-input-workspace";
import { AnalysisPageHeader } from "@/components/new-analysis/analysis-page-header";
import { AnalysisSidebar } from "@/components/new-analysis/analysis-sidebar";
import { FlowContext } from "@/components/new-analysis/flow-context";
import { type AnalysisInputMethod } from "@/components/new-analysis/input-method-tabs";
import { NewAnalysisLayout } from "@/components/new-analysis/new-analysis-layout";

export interface NewAnalysisPageProps {
    files?: File[];
    onFilesChange?: (files: File[]) => void;
    onFileValidationChange?: (validation: FileUploadValidation) => void;
}

/**
 * Top-level New Analysis dashboard page (FE-04A).
 *
 * Renders standalone with no dependency on AppShell or a router (see
 * FE-04A Scope Clarifications), so it can later be embedded inside a
 * shared application shell and mounted at a route without internal
 * restructuring.
 *
 * Owns the active input method so AnalysisPageHeader's title/subtitle can
 * match the selected tab (see docs/issues/File Upload.png and Code
 * Snippet.png).
 *
 * Renders FlowContext above AnalysisPageHeader with currentStep="input"
 * (FE-04C) — this page only represents the Input step; future
 * Analysis/Results pages would pass a different currentStep to the same
 * reusable WorkflowStepper.
 */
export function NewAnalysisPage({ files, onFilesChange, onFileValidationChange }: NewAnalysisPageProps = {}) {
    const [inputMethod, setInputMethod] = useState<AnalysisInputMethod>("upload");

    return (
        <div data-testid="new-analysis-page" className="flex flex-col gap-6 px-6 py-8">
            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
                <FlowContext currentStep="input" />
                <AnalysisPageHeader inputMethod={inputMethod} />
                <NewAnalysisLayout
                    workspace={
                        <AnalysisInputWorkspace
                            inputMethod={inputMethod}
                            onInputMethodChange={setInputMethod}
                            files={files}
                            onFilesChange={onFilesChange}
                            onFileValidationChange={onFileValidationChange}
                        />
                    }
                    sidebar={<AnalysisSidebar />}
                />
            </div>
        </div>
    );
}
