import type { DocumentKind } from "@/lib/api";

export const KIND_OPTIONS: { value: DocumentKind; label: string; hint: string }[] = [
    { value: "standards", label: "Coding standards", hint: "Rules the code should follow." },
    { value: "rubric", label: "Grading rubric", hint: "Criteria the code is marked against." },
    { value: "reference", label: "Other reference", hint: "Background the review should know about." },
];

export function kindLabel(kind: DocumentKind): string {
    return KIND_OPTIONS.find((option) => option.value === kind)?.label ?? "Reference";
}

/** Mirror the backend's limits (MAX_DOCUMENT_BYTES, MAX_DOCUMENTS_PER_REVIEW, REFERENCE_CHAR_BUDGET). */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_ANALYSIS = 5;
export const CHARS_USED_PER_ANALYSIS = 16_000;

export const DOCUMENT_EXTENSIONS = [".md", ".markdown", ".txt", ".pdf", ".docx"];

/** A message when the file can't be added, or null when it can. The backend checks again. */
export function validateDocumentFile(file: File): string | null {
    const lower = file.name.toLowerCase();
    if (!DOCUMENT_EXTENSIONS.some((extension) => lower.endsWith(extension))) {
        return "Use a Markdown, text, PDF or Word (.docx) file, or paste the text instead.";
    }
    if (file.size === 0) return "That file is empty.";
    if (file.size > MAX_DOCUMENT_BYTES) return `That file is too large; the limit is ${MAX_DOCUMENT_BYTES / (1024 * 1024)} MB.`;
    return null;
}
