import { getFilePath } from "@/components/code-file-upload/file-validation";
import { getAccessToken } from "@/lib/auth-token";
import { getDeviceId } from "@/lib/device-id";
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
    /** Set when the backend saved the analysis to the signed-in user's history. */
    analysis_id?: string | null;
}

/** One row of the History list. */
export interface AnalysisSummary {
    id: string;
    created_at: string;
    source_kind: string;
    file_count: number;
    project_id: string | null;
    project_name: string | null;
    primary_goal: string | null;
    framework: string | null;
    total_issues: number;
    failed_files: number;
    issues_by_severity: Record<string, number>;
}

export interface AnalysisPage {
    items: AnalysisSummary[];
    total: number;
}

export interface SavedAnalysis extends AnalysisSummary {
    result: ProjectReviewResult;
}

export interface Project {
    id: string;
    name: string;
    primary_goal: string | null;
    framework: string | null;
    created_at: string;
    updated_at: string;
    file_count: number;
    analysis_count: number;
}

export interface ProjectFileInfo {
    path: string;
    language: string | null;
    size: number;
    updated_at: string | null;
}

export interface ProjectDetail extends Project {
    files: ProjectFileInfo[];
}

export interface ProjectFileContent {
    path: string;
    language: string | null;
    content: string;
}

export interface FilesSaved {
    files: ProjectFileInfo[];
    rejected: { path: string; error: string }[];
}

/** An error response from the API, carrying the HTTP status so callers can react to specific
 * codes (e.g. 403 for the guest analysis cap, FE-NAV-03) instead of matching on message text. */
export class ApiError extends Error {
    status: number;

    constructor(message: string, status: number) {
        super(message);
        this.name = "ApiError";
        this.status = status;
    }
}

async function parseResponse<T>(response: Response): Promise<T> {
    if (response.ok) {
        // 204 No Content (deletes) has no body.
        return (response.status === 204 ? undefined : await response.json()) as T;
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
    throw new ApiError(detail, response.status);
}

async function request<T>(method: string, path: string, init: RequestInit = {}): Promise<T> {
    // A signed-in user's token lets the backend save the analysis to their history.
    const token = await getAccessToken();
    const headers = new Headers(init.headers);
    if (token) {
        headers.set("Authorization", `Bearer ${token}`);
    }
    // Lets the backend cap free analyses per anonymous device; ignored once signed in.
    headers.set("X-Device-Id", getDeviceId());

    let response: Response;
    try {
        response = await fetch(`${API_BASE}${path}`, { ...init, method, headers });
    } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
            throw caught;
        }
        throw new Error(UNREACHABLE_MESSAGE);
    }
    return parseResponse<T>(response);
}

function post<T>(path: string, init: RequestInit): Promise<T> {
    return request<T>("POST", path, init);
}

function jsonBody(value: unknown): RequestInit {
    return { headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) };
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

// ---------------------------------------------------------------- history

export function listAnalyses(
    options: { projectId?: string | "none"; limit?: number; offset?: number } = {},
    signal?: AbortSignal
): Promise<AnalysisPage> {
    const params = new URLSearchParams();
    if (options.projectId) params.set("project_id", options.projectId);
    if (options.limit !== undefined) params.set("limit", String(options.limit));
    if (options.offset !== undefined) params.set("offset", String(options.offset));
    const query = params.size > 0 ? `?${params}` : "";
    return request<AnalysisPage>("GET", `/analyses${query}`, { signal });
}

export function getAnalysis(id: string, signal?: AbortSignal): Promise<SavedAnalysis> {
    return request<SavedAnalysis>("GET", `/analyses/${encodeURIComponent(id)}`, { signal });
}

export function deleteAnalysis(id: string): Promise<void> {
    return request<void>("DELETE", `/analyses/${encodeURIComponent(id)}`);
}

// ---------------------------------------------------------------- projects

export interface ProjectInput {
    name: string;
    primary_goal?: string;
    framework?: string;
}

export function listProjects(signal?: AbortSignal): Promise<Project[]> {
    return request<Project[]>("GET", "/projects", { signal });
}

export function createProject(input: ProjectInput): Promise<Project> {
    return request<Project>("POST", "/projects", jsonBody(input));
}

export function getProject(id: string, signal?: AbortSignal): Promise<ProjectDetail> {
    return request<ProjectDetail>("GET", `/projects/${encodeURIComponent(id)}`, { signal });
}

/** Fields left out stay as they are; an empty goal or framework clears it. */
export function updateProject(id: string, changes: Partial<ProjectInput>): Promise<Project> {
    return request<Project>("PATCH", `/projects/${encodeURIComponent(id)}`, jsonBody(changes));
}

export function deleteProject(id: string): Promise<void> {
    return request<void>("DELETE", `/projects/${encodeURIComponent(id)}`);
}

/** Adds the files to the project, replacing any with the same path. */
export function saveProjectFiles(id: string, files: File[]): Promise<FilesSaved> {
    const body = new FormData();
    for (const file of files) {
        body.append("files", file, getFilePath(file));
    }
    return request<FilesSaved>("PUT", `/projects/${encodeURIComponent(id)}/files`, { body });
}

export function getProjectFile(id: string, path: string, signal?: AbortSignal): Promise<ProjectFileContent> {
    const query = new URLSearchParams({ path });
    return request<ProjectFileContent>("GET", `/projects/${encodeURIComponent(id)}/file?${query}`, { signal });
}

export function deleteProjectFile(id: string, path: string): Promise<void> {
    const query = new URLSearchParams({ path });
    return request<void>("DELETE", `/projects/${encodeURIComponent(id)}/file?${query}`);
}

/** Reviews the project's saved files and saves the result to its history. */
export function analyzeProject(id: string, signal?: AbortSignal): Promise<ProjectReviewResult> {
    return request<ProjectReviewResult>("POST", `/projects/${encodeURIComponent(id)}/analyze`, { signal });
}
