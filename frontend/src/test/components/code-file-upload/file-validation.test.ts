import {
    ACCEPTED_FILE_EXTENSIONS,
    addFilesWithinLimits,
    formatFileSize,
    getFileUploadValidation,
    getFileTypeLabel,
    MAX_UPLOAD_BYTES,
    MAX_UPLOAD_FILES,
} from "@/components/code-file-upload/file-validation";

function createFile(name: string, size = 1): File {
    return new File([new Uint8Array(size)], name, { lastModified: 1 });
}

describe("file upload validation", () => {
    it("accepts Python, JavaScript, TypeScript, Java, C++, and SQL source file extensions", () => {
        for (const extension of [".py", ".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts", ".java", ".cpp", ".cc", ".cxx", ".c++", ".hpp", ".hh", ".hxx", ".h", ".sql"]) {
            expect(ACCEPTED_FILE_EXTENSIONS).toContain(extension);
            expect(addFilesWithinLimits([], [createFile(`source${extension}`)]).files).toHaveLength(1);
        }
    });

    it("rejects languages the backend cannot review, such as Rust", () => {
        const result = addFilesWithinLimits([], [createFile("main.rs")]);

        expect(result.files).toHaveLength(0);
        expect(result.errors).toHaveLength(1);
    });

    it("rejects unsupported file types and preserves existing accepted files", () => {
        const existing = createFile("main.ts");
        const result = addFilesWithinLimits([existing], [createFile("notes.txt")]);

        expect(result.files).toEqual([existing]);
        expect(result.errors).toContain(
            "Unsupported file type. Choose Python, JavaScript, TypeScript, Java, C++, or SQL source files."
        );
    });

    it("accepts exactly 25 files and rejects additional files", () => {
        const initialFiles = Array.from({ length: MAX_UPLOAD_FILES }, (_, index) =>
            createFile(`file-${index}.ts`)
        );
        const result = addFilesWithinLimits(initialFiles, [createFile("extra.ts")]);

        expect(result.files).toHaveLength(MAX_UPLOAD_FILES);
        expect(result.errors).toContain(`You can select up to ${MAX_UPLOAD_FILES} files.`);
    });

    it("supports a single-file limit and rejects a second file", () => {
        const first = createFile("a.ts");
        const result = addFilesWithinLimits([first], [createFile("b.ts")], { maxFiles: 1 });

        expect(result.files).toEqual([first]);
        expect(result.errors).toContain("You can select up to 1 file.");
    });

    it("rejects a single file over the per-file limit but keeps the others", () => {
        const small = createFile("small.ts", 10);
        const result = addFilesWithinLimits([], [createFile("big.ts", 300 * 1024), small], {
            maxFileBytes: 200 * 1024,
        });

        expect(result.files).toEqual([small]);
        expect(result.errors).toContain("big.ts is larger than the 200 KB per-file limit.");
    });

    it("supports a custom size limit", () => {
        const result = addFilesWithinLimits([], [createFile("big.ts", 300 * 1024)], {
            maxFiles: 1,
            maxBytes: 200 * 1024,
        });

        expect(result.files).toHaveLength(0);
        expect(result.errors).toContain("The file size cannot exceed 200 KB.");
    });

    it("accepts a total size of exactly 10 MB and rejects files that exceed it", () => {
        const limitFile = createFile("large.ts", MAX_UPLOAD_BYTES);
        const result = addFilesWithinLimits([], [limitFile, createFile("extra.py")]);

        expect(result.files).toEqual([limitFile]);
        expect(result.errors).toContain("The combined file size cannot exceed 10 MB.");
    });

    it("ignores duplicate selections", () => {
        const selected = createFile("main.ts");
        const duplicate = createFile("main.ts");
        const result = addFilesWithinLimits([selected], [duplicate]);

        expect(result.files).toEqual([selected]);
        expect(result.errors).toEqual([]);
    });

    it("formats file sizes and extensions for selected file rows", () => {
        expect(formatFileSize(0)).toBe("0 B");
        expect(formatFileSize(2048)).toBe("2.0 KB");
        expect(formatFileSize(1024 * 1024)).toBe("1.0 MB");
        expect(getFileTypeLabel("handler.ts")).toBe("TS");
    });

    it("reports whether the selection is ready without hiding rejected-file feedback", () => {
        expect(getFileUploadValidation([])).toEqual({ isReady: false, errors: [] });
        expect(getFileUploadValidation([createFile("main.ts")], ["Unsupported file type."])).toEqual({
            isReady: true,
            errors: ["Unsupported file type."],
        });
    });
});
