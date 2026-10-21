import { getFilePath } from "@/components/code-file-upload/file-validation";
import { getAccessToken } from "@/lib/auth-token";
import type { SupportedLanguage } from "@/lib/languages";
import { contextForRequest, type ProjectContext } from "@/lib/project-context";

/** Proxied to the FastAPI backend by the Vite dev server (see vite.config.ts). */
const API_BASE = "/api";
const UNREACHABLE_MESSAGE = "Could not reach the analysis server. Is the backend running?";

export type IssueSeverity = "info" | "warning" | "error";

/** Another file an issue involves, from the cross-file context the model was given. */
export interface IssueLocation {
    file: string;
    line: number | null;
}

export interface ReviewIssue {
    line: number;
    // Intentionally a loose string rather than a union/enum: the backend's
    // category taxonomy isn't guaranteed stable or exhaustive, so we avoid
    // tightly coupling the frontend type to it.
    category: string;
    severity: IssueSeverity;
    message: string;
    suggestion: string | null;
    related_locations?: IssueLocation[];
}

export interface ReviewResult {
    issues: ReviewIssue[];
    summary: string;
}

/** Outcome for one file of a project; a failing file never fails the whole review. */
export interface FileReview {
    path: string;
    language: string | null;
    status: "ok" | "error";
    error: string | null;
    summary: string | null;
    issues: ReviewIssue[];
    /** Neighbours in the import graph, from this file's point of view. */
    related?: RelatedRef[];
}

export interface RelatedRef {
    path: string;
    direction: "imports" | "imported_by";
    names: string[];
}

export interface IssueCounts {
    error: number;
    warning: number;
    info: number;
}

export interface GraphNode {
    path: string;
    language: string;
    line_count: number;
    function_count: number;
    class_count: number;
    max_complexity: number;
    issue_counts: IssueCounts;
}

export interface GraphEdge {
    source: string;
    target: string;
    kind: "static" | "reexport" | "require" | "dynamic";
    names: string[];
    line: number;
}

/** Import relations between the uploaded files; `source` imports `target`. */
export interface ProjectGraph {
    nodes: GraphNode[];
    edges: GraphEdge[];
    cycles: string[][];
    clusters: string[][];
    /** File path -> relative imports that matched no uploaded file. */
    unresolved: Record<string, string[]>;
}

/** A problem spanning several files; "static" ones come from the graph and AST, not the model. */
export interface ProjectIssue {
    severity: IssueSeverity;
    category: string;
    message: string;
    suggestion: string | null;
    files: string[];
    origin: "static" | "llm";
}

export interface ProjectStats {
    total_files: number;
    failed_files: number;
    total_issues: number;
    issues_by_severity: Record<string, number>;
    issues_by_category: Record<string, number>;
}

export interface ProjectFindings {
    summary: string | null;
    stats: ProjectStats;
    issues: ProjectIssue[];
}

export interface ProjectReviewResult {
    files: FileReview[];
    graph?: ProjectGraph | null;
    project?: ProjectFindings | null;
}

async function parseResponse<T>(response: Response): Promise<T> {
    if (response.ok) {
        return (await response.json()) as T;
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

async function post<T>(path: string, init: RequestInit): Promise<T> {
    // A signed-in user's token lets the backend save the analysis to their history.
    const token = await getAccessToken();
    const headers = new Headers(init.headers);
    if (token) {
        headers.set("Authorization", `Bearer ${token}`);
    }

    let response: Response;
    try {
        response = await fetch(`${API_BASE}${path}`, { method: "POST", ...init, headers });
    } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
            throw caught;
        }
        throw new Error(UNREACHABLE_MESSAGE);
    }
    return parseResponse<T>(response);
}

export function reviewSnippet(
    source: string,
    language: SupportedLanguage,
    signal?: AbortSignal,
    context?: ProjectContext
): Promise<ReviewResult> {
    const payload: Record<string, unknown> = { source, language };
    const cleaned = contextForRequest(context);
    if (cleaned) {
        payload.context = cleaned;
    }
    return post<ReviewResult>("/review", {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal,
    });
}

/**
 * Sends each file under its relative path (when the browser provides one), so the backend can
 * tell `src/utils.py` from `lib/utils.py`. The backend detects each file's language itself.
 */
export function reviewProject(
    files: File[],
    signal?: AbortSignal,
    context?: ProjectContext
): Promise<ProjectReviewResult> {
    const body = new FormData();
    for (const file of files) {
        body.append("files", file, getFilePath(file));
    }
    const cleaned = contextForRequest(context);
    if (cleaned) {
        body.append("context", JSON.stringify(cleaned));
    }
    return post<ProjectReviewResult>("/review/project", { body, signal });
}
