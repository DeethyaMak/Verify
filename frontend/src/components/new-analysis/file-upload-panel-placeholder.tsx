/**
 * Temporary integration slot for the future FileUploadPanel (owned by
 * Developer 1, not yet implemented). Implements no upload logic, drag/drop,
 * or file list — see FE-04A Scope Clarifications. Replace with
 * `<FileUploadPanel />` once it exists; no other restructuring should be
 * required.
 *
 * Note for Developer 1: the real FileUploadPanel should match the
 * CodeSnippetInput's footprint (same width/height within the shared
 * AnalysisInputWorkspace card) so toggling between "File upload" and
 * "Paste code" doesn't resize the surrounding layout. Any content that
 * overflows those dimensions (e.g. a long file list) should scroll within
 * the panel rather than growing it. Do not change CodeSnippetInput itself
 * to accommodate this — it is out of scope here.
 */
export function FileUploadPanelPlaceholder() {
    return (
        <div
            data-testid="file-upload-panel-placeholder"
            className="flex min-h-[240px] items-center justify-center rounded-xl border border-dashed border-line bg-surface text-sm text-subtle"
        >
            File upload coming soon
        </div>
    );
}
