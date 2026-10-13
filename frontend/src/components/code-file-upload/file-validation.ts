export const MAX_UPLOAD_FILES = 25;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ACCEPTED_FILE_EXTENSIONS = [
    ".py",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    ".ts",
    ".tsx",
    ".mts",
    ".cts",
    // ".java", // Disabled until the backend has a Java parser.
] as const;

export interface FileSelectionResult {
    files: File[];
    errors: string[];
}

export interface FileUploadValidation {
    isReady: boolean;
    errors: string[];
}

export function getFileUploadValidation(files: File[], errors: string[] = []): FileUploadValidation {
    return {
        isReady: files.length > 0,
        errors,
    };
}

function getFileKey(file: File): string {
    const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    return `${path}:${file.size}:${file.lastModified}`;
}

function hasAcceptedExtension(fileName: string): boolean {
    const normalizedName = fileName.toLowerCase();
    return ACCEPTED_FILE_EXTENSIONS.some((extension) => normalizedName.endsWith(extension));
}

export interface UploadLimits {
    maxFiles?: number;
    /** Combined size of all selected files. */
    maxBytes?: number;
    /** Size of any single file; unlimited when omitted. */
    maxFileBytes?: number;
}

export function describeSize(bytes: number): string {
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${Number(mb.toFixed(1))} MB` : `${Number((bytes / 1024).toFixed(1))} KB`;
}

export function addFilesWithinLimits(
    currentFiles: File[],
    incomingFiles: File[],
    { maxFiles = MAX_UPLOAD_FILES, maxBytes = MAX_UPLOAD_BYTES, maxFileBytes }: UploadLimits = {}
): FileSelectionResult {
    const files = [...currentFiles];
    const knownFileKeys = new Set(currentFiles.map(getFileKey));
    const errors = new Set<string>();
    let totalBytes = currentFiles.reduce((total, file) => total + file.size, 0);

    for (const file of incomingFiles) {
        const key = getFileKey(file);
        if (knownFileKeys.has(key)) {
            continue;
        }

        if (!hasAcceptedExtension(file.name)) {
            // Add ", or Java" back to this message with Java support.
            errors.add("Unsupported file type. Choose Python, JavaScript, or TypeScript source files.");
            continue;
        }

        if (maxFileBytes !== undefined && file.size > maxFileBytes) {
            errors.add(`${file.name} is larger than the ${describeSize(maxFileBytes)} per-file limit.`);
            continue;
        }

        if (files.length >= maxFiles) {
            errors.add(`You can select up to ${maxFiles} ${maxFiles === 1 ? "file" : "files"}.`);
            continue;
        }

        if (totalBytes + file.size > maxBytes) {
            errors.add(
                maxFiles === 1
                    ? `The file size cannot exceed ${describeSize(maxBytes)}.`
                    : `The combined file size cannot exceed ${describeSize(maxBytes)}.`
            );
            continue;
        }

        files.push(file);
        knownFileKeys.add(key);
        totalBytes += file.size;
    }

    return { files, errors: [...errors] };
}

export function formatFileSize(size: number): string {
    if (size < 1024) {
        return `${size} B`;
    }

    if (size < 1024 * 1024) {
        return `${(size / 1024).toFixed(1)} KB`;
    }

    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function getFileTypeLabel(fileName: string): string {
    const extension = fileName.split(".").pop();
    return extension ? extension.toUpperCase() : "FILE";
}

export function getFilePath(file: File): string {
    return (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
}
