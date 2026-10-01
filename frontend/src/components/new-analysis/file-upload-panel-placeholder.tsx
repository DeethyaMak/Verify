/**
 * Temporary integration slot for the future FileUploadPanel (owned by
 * Developer 1, not yet implemented). Implements no upload logic, drag/drop,
 * or file list — see FE-04A Scope Clarifications. Replace with
 * `<FileUploadPanel />` once it exists; no other restructuring should be
 * required.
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
