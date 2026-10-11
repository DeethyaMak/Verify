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
    ".java",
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

export function addFilesWithinLimits(currentFiles: File[], incomingFiles: File[]): FileSelectionResult {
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
            errors.add("Unsupported file type. Choose Python, JavaScript, TypeScript, or Java source files.");
            continue;
        }

        if (files.length >= MAX_UPLOAD_FILES) {
            errors.add(`You can select up to ${MAX_UPLOAD_FILES} files.`);
            continue;
        }

        if (totalBytes + file.size > MAX_UPLOAD_BYTES) {
            errors.add("The combined file size cannot exceed 10 MB.");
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
