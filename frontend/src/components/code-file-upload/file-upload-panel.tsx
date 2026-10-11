import { useRef, useState, type DragEvent } from "react";
import { FileCode2, UploadCloud, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
    ACCEPTED_FILE_EXTENSIONS,
    addFilesWithinLimits,
    describeSize,
    formatFileSize,
    getFilePath,
    getFileTypeLabel,
    getFileUploadValidation,
    MAX_UPLOAD_BYTES,
    MAX_UPLOAD_FILES,
    type FileUploadValidation,
    type UploadLimits,
} from "./file-validation";

export interface FileUploadPanelProps {
    files: File[];
    onFilesChange: (files: File[]) => void;
    onValidationChange?: (validation: FileUploadValidation) => void;
    disabled?: boolean;
    /** Overrides the default 25 file / 10 MB limits (e.g. `{ maxFiles: 1 }` for single-file mode). */
    limits?: UploadLimits;
}

export function FileUploadPanel({
    files,
    onFilesChange,
    onValidationChange,
    disabled = false,
    limits,
}: FileUploadPanelProps) {
    const maxFiles = limits?.maxFiles ?? MAX_UPLOAD_FILES;
    const maxBytes = limits?.maxBytes ?? MAX_UPLOAD_BYTES;
    const maxFileBytes = limits?.maxFileBytes;
    const inputRef = useRef<HTMLInputElement>(null);
    const [isDragOver, setIsDragOver] = useState(false);
    const [selectionErrors, setSelectionErrors] = useState<string[]>([]);
    const totalBytes = files.reduce((total, file) => total + file.size, 0);
    const accept = ACCEPTED_FILE_EXTENSIONS.join(",");

    const addSelection = (selection: FileList | File[]) => {
        const result = addFilesWithinLimits(files, Array.from(selection), limits);
        if (result.files.length !== files.length) {
            onFilesChange(result.files);
        }
        setSelectionErrors(result.errors);
        onValidationChange?.(getFileUploadValidation(result.files, result.errors));
    };

    const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
        event.preventDefault();
        setIsDragOver(false);
        if (!disabled && event.dataTransfer.files.length > 0) {
            addSelection(event.dataTransfer.files);
        }
    };

    const removeFile = (fileToRemove: File) => {
        const removedKey = getFilePath(fileToRemove);
        const nextFiles = files.filter((file) =>
            getFilePath(file) !== removedKey
            || file.size !== fileToRemove.size
            || file.lastModified !== fileToRemove.lastModified
        );
        onFilesChange(nextFiles);
        setSelectionErrors([]);
        onValidationChange?.(getFileUploadValidation(nextFiles));
    };

    return (
        <section
            data-testid="file-upload-panel"
            className="flex h-[510px] min-w-0 flex-col gap-4 overflow-hidden"
        >
            <input
                ref={inputRef}
                aria-label="Choose source files"
                className="sr-only"
                type="file"
                accept={accept}
                multiple={maxFiles > 1}
                disabled={disabled}
                tabIndex={-1}
                onChange={(event) => {
                    if (event.currentTarget.files) {
                        addSelection(event.currentTarget.files);
                    }
                    event.currentTarget.value = "";
                }}
            />

            <button
                type="button"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
                onDragEnter={(event) => {
                    event.preventDefault();
                    if (!disabled) setIsDragOver(true);
                }}
                onDragOver={(event) => {
                    event.preventDefault();
                    if (!disabled) setIsDragOver(true);
                }}
                onDragLeave={(event) => {
                    event.preventDefault();
                    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) {
                        return;
                    }
                    setIsDragOver(false);
                }}
                onDrop={handleDrop}
                className={cn(
                    "flex min-h-[140px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-center transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
                    disabled
                        ? "cursor-not-allowed border-line bg-surface-raised text-subtle opacity-60"
                        : isDragOver
                            ? "border-brand bg-brand/10 text-foreground"
                            : "border-line-strong bg-surface-raised text-muted-foreground hover:border-brand/70"
                )}
            >
                <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-brand/30 bg-brand/10 text-brand">
                    <UploadCloud className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-foreground">
                    {isDragOver ? "Drop files to add them" : "Drop source files here, or browse"}
                </span>
                <span className="text-xs text-subtle">
                    {maxFiles === 1
                        ? `1 file · ${describeSize(maxBytes)} max`
                        : `Up to ${maxFiles} files${maxFileBytes ? ` · ${describeSize(maxFileBytes)} each` : ""} · ${describeSize(maxBytes)} total`}
                    {" · Python, JavaScript, and TypeScript"}
                </span>
            </button>

            {selectionErrors.length > 0 && (
                <div role="status" aria-live="polite" className="space-y-1 text-xs text-destructive">
                    {selectionErrors.map((error) => <p key={error}>{error}</p>)}
                </div>
            )}

            {files.length > 0 && (
                <div className="flex min-h-0 flex-1 flex-col">
                    <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2 font-medium text-muted-foreground">
                            <span>Selected files</span>
                            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand/15 px-1.5 text-[10px] text-brand-soft">
                                {files.length}
                            </span>
                        </div>
                        <span className="shrink-0 text-subtle">{formatFileSize(totalBytes)} total</span>
                    </div>

                    <ul
                        aria-label="Selected files"
                        className="min-h-0 flex-1 min-w-0 space-y-2 overflow-y-auto"
                    >
                        {files.map((file) => (
                            <li
                                key={`${getFilePath(file)}:${file.size}:${file.lastModified}`}
                                className="flex min-w-0 items-center gap-3 rounded-lg border border-line bg-surface-raised px-3 py-2.5"
                            >
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand/10 text-brand-soft">
                                    <FileCode2 className="h-4 w-4" aria-hidden="true" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-xs font-medium text-foreground">
                                        {file.name}
                                    </span>
                                    {getFilePath(file) !== file.name && (
                                        <span className="block truncate font-mono text-[10px] text-subtle">
                                            {getFilePath(file)}
                                        </span>
                                    )}
                                </span>
                                <span className="shrink-0 font-mono text-[10px] text-brand-cool">
                                    {getFileTypeLabel(file.name)}
                                </span>
                                <span className="w-14 shrink-0 text-right font-mono text-[10px] text-subtle">
                                    {formatFileSize(file.size)}
                                </span>
                                <button
                                    type="button"
                                    aria-label={`Remove ${file.name}`}
                                    disabled={disabled}
                                    onClick={() => removeFile(file)}
                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-subtle hover:bg-surface-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}
