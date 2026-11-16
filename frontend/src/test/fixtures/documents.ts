import type { DocumentDetail, DocumentSummary } from "@/lib/api";

export function doc(overrides: Partial<DocumentSummary> = {}): DocumentSummary {
    return {
        id: "d1",
        name: "Team standards",
        kind: "standards",
        filename: "standards.md",
        char_count: 1200,
        created_at: "2026-01-02T10:00:00+00:00",
        ...overrides,
    };
}

export function docDetail(overrides: Partial<DocumentDetail> = {}): DocumentDetail {
    return { ...doc(), content: "Every public function must have a docstring.", ...overrides };
}
