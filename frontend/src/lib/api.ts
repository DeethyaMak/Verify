import type { SupportedLanguage } from "@/lib/languages";

/** Proxied to the FastAPI backend by the Vite dev server (see vite.config.ts). */
const API_BASE = "/api";
const UNREACHABLE_MESSAGE = "Could not reach the analysis server. Is the backend running?";

export type IssueSeverity = "info" | "warning" | "error";

export interface ReviewIssue {
    line: number;
    // Intentionally a loose string rather than a union/enum: the backend's
    // category taxonomy isn't guaranteed stable or exhaustive, so we avoid
    // tightly coupling the frontend type to it.
    category: string;
    severity: IssueSeverity;
    message: string;
    suggestion: string | null;
}

export interface ReviewResult {
    issues: ReviewIssue[];
    summary: string;
}

async function parseResponse(response: Response): Promise<ReviewResult> {
    if (response.ok) {
        return (await response.json()) as ReviewResult;
    }

    let detail = `Analysis failed (HTTP ${response.status}).`;
    const raw = await response.text().catch(() => "");
    if (!raw && response.status >= 500) {
        // The dev proxy answers with an empty 5xx when the backend isn't running.
        detail = UNREACHABLE_MESSAGE;
    } else {
        try {
            const body = JSON.parse(raw);
            if (typeof body?.detail === "string") {
                detail = body.detail;
            }
        } catch {
            // Non-JSON error body: keep the generic message.
        }
    }
    throw new Error(detail);
}

async function post(path: string, init: RequestInit): Promise<ReviewResult> {
    let response: Response;
    try {
        response = await fetch(`${API_BASE}${path}`, { method: "POST", ...init });
    } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
            throw caught;
        }
        throw new Error(UNREACHABLE_MESSAGE);
    }
    return parseResponse(response);
}

export function reviewSnippet(
    source: string,
    language: SupportedLanguage,
    signal?: AbortSignal
): Promise<ReviewResult> {
    return post("/review", {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, language }),
        signal,
    });
}

/** The backend detects the language from the file extension. */
export function reviewFile(file: File, signal?: AbortSignal): Promise<ReviewResult> {
    const body = new FormData();
    body.append("file", file);
    return post("/review/file", { body, signal });
}
