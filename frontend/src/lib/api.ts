import { getFilePath } from "@/components/code-file-upload/file-validation";
import { resolveApiBase } from "@/lib/api-base";
import { configuredApiBase } from "@/lib/api-base-env";
import { getAccessToken } from "@/lib/auth-token";
import { getDeviceId } from "@/lib/device-id";
import type { SupportedLanguage } from "@/lib/languages";
import { contextForRequest, type ProjectContext } from "@/lib/project-context";

const API_BASE = resolveApiBase(configuredApiBase);
const UNREACHABLE_MESSAGE = "Could not reach the analysis server. Is the backend running?";

export type IssueSeverity = "info" | "warning" | "error";

/** Another file an issue involves, from the cross-file context the model was given. */
export interface IssueLocation {
    file: string;
    line: number | null;
}

/** How well the backend could support a finding. It decides this; the frontend only shows it. */
export type VerificationStatus = "verified" | "review" | "unverified";

export type VerificationCounts = Record<VerificationStatus, number>;

export interface ReviewIssue {
    line: number;
    // The backend's list is in backend/app/llm/schemas.py (FindingCategory). Kept a plain string here so a
    // category added there still displays.
    category: string;
    /** Missing only from a backend older than verification statuses. */
    verificationStatus?: VerificationStatus;
    severity: IssueSeverity;
    message: string;
    suggestion: string | null;
    related_locations?: IssueLocation[];
}

/** Which of the user's documents a review was judged against (names and sizes, never their text). */
export interface ReferenceUsed {
    documents: { id: string; name: string; kind: DocumentKind; chars_used: number; chars_total: number }[];
    /** True when a long document was cut to fit what the model is given. */
    truncated: boolean;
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
    verificationStatus?: VerificationStatus;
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
    reference?: ReferenceUsed | null;
    /** Totals over every finding above, per file and cross-file. */
    verificationCounts?: VerificationCounts;
    issuesByCategory?: Record<string, number>;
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
    /** The version the project's files currently match. */
    head_version_id?: string | null;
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
    /** The backend's stable identifier for the failure, when it sends one. */
    code?: string;

    constructor(message: string, status: number, code?: string) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.code = code;
    }
}

async function parseResponse<T>(response: Response, failure = "Analysis failed"): Promise<T> {
    if (response.ok) {
        // 204 No Content (deletes) has no body.
        return (response.status === 204 ? undefined : await response.json()) as T;
    }

    let detail = `${failure} (HTTP ${response.status}).`;
    let code: string | undefined;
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
            if (typeof body?.code === "string") {
                code = body.code;
            }
        } catch {
            // Non-JSON error body: keep the generic message.
        }
    }
    throw new ApiError(detail, response.status, code);
}

/** A request carrying the caller's identity. Resolves with any response; rejects only when none arrived. */
async function send(method: string, path: string, init: RequestInit = {}): Promise<Response> {
    // A signed-in user's token lets the backend save the analysis to their history.
    const token = await getAccessToken();
    const headers = new Headers(init.headers);
    if (token) {
        headers.set("Authorization", `Bearer ${token}`);
    }
    // Lets the backend cap free analyses per anonymous device; ignored once signed in.
    headers.set("X-Device-Id", getDeviceId());

    try {
        return await fetch(`${API_BASE}${path}`, { ...init, method, headers });
    } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
            throw caught;
        }
        throw new Error(UNREACHABLE_MESSAGE);
    }
}

async function request<T>(method: string, path: string, init: RequestInit = {}): Promise<T> {
    return parseResponse<T>(await send(method, path, init));
}

function post<T>(path: string, init: RequestInit): Promise<T> {
    return request<T>("POST", path, init);
}

function jsonBody(value: unknown): RequestInit {
    return { headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) };
}

// ---------------------------------------------------------------- analysis jobs (reviews that run in the background)

export type AnalysisJobState = "queued" | "running" | "completed" | "failed" | "cancelled";

export interface AnalysisJobStage {
    id: "parsing" | "relationships" | "file_review" | "project_review" | "saving";
    name: string;
    status: "pending" | "running" | "completed" | "failed" | "cancelled" | "skipped";
    startedAt?: string;
    completedAt?: string;
    /** Set once the stage has completed. */
    durationMs?: number;
}

export interface AnalysisJobError {
    code: "model_rate_limited" | "no_files_reviewed" | "internal_error";
    message: string;
    files?: { path: string; message: string }[];
}

/** A job's status. These keys are camelCase; the results themselves are shaped like the rest of the API. */
export interface AnalysisJob {
    analysisId: string;
    status: AnalysisJobState;
    /** 0-100. */
    progressPercent: number;
    stages: AnalysisJobStage[];
    metrics: { filesIndexed: number; totalFiles: number; linesInspected: number };
    startedAt?: string;
    finishedAt?: string;
    estimatedRemainingSeconds?: number;
    saved?: boolean;
    error?: AnalysisJobError;
}

/*
 * Starting a job takes no abort signal on purpose: abandoning the request would not stop the backend from
 * creating the job, and without its id nothing could cancel it.
 */

export function startSnippetJob(
    source: string,
    language: SupportedLanguage,
    context?: ProjectContext,
    documentIds: string[] = []
): Promise<AnalysisJob> {
    const payload: Record<string, unknown> = { source, language };
    const cleaned = contextForRequest(context);
    if (cleaned) {
        payload.context = cleaned;
    }
    if (documentIds.length > 0) {
        payload.document_ids = documentIds;
    }
    return post<AnalysisJob>("/analysis-jobs/snippet", jsonBody(payload));
}

/**
 * Sends each file under its relative path (when the browser provides one), so the backend can
 * tell `src/utils.py` from `lib/utils.py`. The backend detects each file's language itself.
 */
export function startProjectJob(
    files: File[],
    context?: ProjectContext,
    documentIds: string[] = []
): Promise<AnalysisJob> {
    const body = new FormData();
    for (const file of files) {
        body.append("files", file, getFilePath(file));
    }
    const cleaned = contextForRequest(context);
    if (cleaned) {
        body.append("context", JSON.stringify(cleaned));
    }
    for (const id of documentIds) {
        body.append("document_ids", id);
    }
    return post<AnalysisJob>("/analysis-jobs", { body });
}

export function getAnalysisJob(id: string, signal?: AbortSignal): Promise<AnalysisJob> {
    return request<AnalysisJob>("GET", `/analysis-jobs/${encodeURIComponent(id)}`, { signal });
}

/** Only a completed job has results. */
export function getAnalysisJobResult(id: string, signal?: AbortSignal): Promise<ProjectReviewResult> {
    return request<ProjectReviewResult>("GET", `/analysis-jobs/${encodeURIComponent(id)}/result`, { signal });
}

/** Safe to repeat. Fails with a 409 once the job has finished or is being saved. */
export function cancelAnalysisJob(id: string): Promise<AnalysisJob> {
    return request<AnalysisJob>("POST", `/analysis-jobs/${encodeURIComponent(id)}/cancel`);
}

export interface ReviewEstimateInput {
    fileCount: number;
    totalBytes: number;
    languages: string[];
    documentIds?: string[];
}

export interface ReviewEstimate {
    seconds: number;
    label: string;
}

/**
 * A quick, heuristic estimate of how long an audit will take (FE-04F), from input shape alone --
 * never the file/snippet contents. Safe to call on every input change; callers debounce and
 * ignore stale responses themselves (see useReviewEstimate).
 */
export function getReviewEstimate(input: ReviewEstimateInput, signal?: AbortSignal): Promise<ReviewEstimate> {
    const { headers, body } = jsonBody({
        file_count: input.fileCount,
        total_bytes: input.totalBytes,
        languages: input.languages,
        document_ids: input.documentIds ?? [],
    });
    return post<ReviewEstimate>("/review/estimate", { headers, body, signal });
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

/** Reviews the project's saved files and saves the result to its history, judged against `documentIds` if given. */
export function analyzeProject(id: string, signal?: AbortSignal, documentIds: string[] = []): Promise<ProjectReviewResult> {
    const init = documentIds.length > 0 ? { ...jsonBody({ document_ids: documentIds }), signal } : { signal };
    return request<ProjectReviewResult>("POST", `/projects/${encodeURIComponent(id)}/analyze`, init);
}

// ---------------------------------------------------------------- the user's documents

export type DocumentKind = "standards" | "rubric" | "reference";

export interface DocumentSummary {
    id: string;
    name: string;
    kind: DocumentKind;
    /** The uploaded file's name; null for pasted text. */
    filename: string | null;
    char_count: number;
    created_at: string;
}

export interface DocumentDetail extends DocumentSummary {
    /** The text the backend extracted, which is what a review is judged against. */
    content: string;
}

export function listDocuments(signal?: AbortSignal): Promise<DocumentSummary[]> {
    return request<DocumentSummary[]>("GET", "/documents", { signal });
}

export function getDocument(id: string, signal?: AbortSignal): Promise<DocumentDetail> {
    return request<DocumentDetail>("GET", `/documents/${encodeURIComponent(id)}`, { signal });
}

/** Markdown, text, PDF or Word. The backend extracts the text; `name` defaults to the file's name. */
export function uploadDocument(file: File, options: { name?: string; kind: DocumentKind }): Promise<DocumentSummary> {
    const body = new FormData();
    body.append("file", file, file.name);
    body.append("kind", options.kind);
    if (options.name?.trim()) body.append("name", options.name.trim());
    return request<DocumentSummary>("POST", "/documents", { body });
}

export function createTextDocument(input: { name: string; kind: DocumentKind; text: string }): Promise<DocumentSummary> {
    return request<DocumentSummary>("POST", "/documents/text", jsonBody(input));
}

export function updateDocument(id: string, changes: { name?: string; kind?: DocumentKind }): Promise<DocumentSummary> {
    return request<DocumentSummary>("PATCH", `/documents/${encodeURIComponent(id)}`, jsonBody(changes));
}

export function deleteDocument(id: string): Promise<void> {
    return request<void>("DELETE", `/documents/${encodeURIComponent(id)}`);
}

// ---------------------------------------------------------------- versions

export type VersionSource = "upload" | "fix" | "manual";
export type VersionFileStatus = "added" | "modified" | "deleted" | "unchanged";

/** The latest analysis that ran on a version. */
export interface VersionAnalysis {
    id: string;
    total_issues: number;
    created_at: string;
}

/** One snapshot of a project's files. A version with several children is where the history branches. */
export interface VersionNode {
    id: string;
    parent_id: string | null;
    source: VersionSource;
    message: string;
    created_at: string;
    file_count: number;
    files_changed: number;
    /** Lines added and removed compared with the parent. */
    added: number;
    removed: number;
    is_head: boolean;
    analysis: VersionAnalysis | null;
}

export interface VersionTree {
    head_id: string | null;
    /** Oldest first; every parent comes before its children. */
    versions: VersionNode[];
}

export interface VersionFile {
    path: string;
    status: VersionFileStatus;
    added: number;
    removed: number;
    /** null for a file the version deleted. */
    size: number | null;
}

export interface VersionDetail extends VersionNode {
    files: VersionFile[];
}

export interface VersionDiff {
    path: string;
    status: VersionFileStatus;
    /** A unified diff against the parent version; empty when nothing changed. */
    diff: string;
}

export function listVersions(projectId: string, signal?: AbortSignal): Promise<VersionTree> {
    return request<VersionTree>("GET", `/projects/${encodeURIComponent(projectId)}/versions`, { signal });
}

export function getVersion(projectId: string, versionId: string, signal?: AbortSignal): Promise<VersionDetail> {
    return request<VersionDetail>(
        "GET",
        `/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionId)}`,
        { signal }
    );
}

export function getVersionDiff(
    projectId: string,
    versionId: string,
    path: string,
    signal?: AbortSignal
): Promise<VersionDiff> {
    const query = new URLSearchParams({ path });
    return request<VersionDiff>(
        "GET",
        `/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionId)}/diff?${query}`,
        { signal }
    );
}

/** Makes the project's files match the version. Nothing is deleted; later versions stay in the tree. */
export function checkoutVersion(projectId: string, versionId: string): Promise<ProjectDetail> {
    return request<ProjectDetail>(
        "POST",
        `/projects/${encodeURIComponent(projectId)}/checkout`,
        jsonBody({ version_id: versionId })
    );
}

// ---------------------------------------------------------------- fixes

/** Replace `original` with `replacement` in the file at `path`. `original` is copied from the file. */
export interface FixEdit {
    path: string;
    original: string;
    replacement: string;
    /** Where the finding was; settles which match to change when the text appears more than once. */
    line?: number | null;
}

export interface FixSuggestion {
    available: boolean;
    /** Why there is no fix. */
    reason: string | null;
    edit: FixEdit | null;
    /** "static": from a check that needs no model. "llm": written by the model, so it can be wrong. */
    origin: "static" | "llm" | null;
    explanation: string | null;
}

export interface FixFilePreview {
    path: string;
    /** A unified diff of the project's current file. */
    diff: string;
    added: number;
    removed: number;
}

export interface FixPreview {
    /** The files the edits change. */
    files: FixFilePreview[];
    added: number;
    removed: number;
    /** The version the preview was made against; send it back when applying. */
    head_id: string | null;
}

/**
 * A finding, as it was reported. With an `analysis_id` the fix is worked out from the text that saved analysis
 * ran on; without one, from the project's file as it is now.
 */
export interface FixTarget {
    analysis_id?: string;
    path: string;
    line: number;
    category: string;
    message: string;
    severity?: string;
    suggestion?: string | null;
}

/** The fix for one finding: a mechanical one when the checks know it, otherwise one the model writes. */
export function suggestFix(projectId: string, target: FixTarget, signal?: AbortSignal): Promise<FixSuggestion> {
    return request<FixSuggestion>("POST", `/projects/${encodeURIComponent(projectId)}/fixes/suggest`, {
        ...jsonBody(target),
        signal,
    });
}

/** A finding named by where it is and what it says. */
export interface FixIssueRef {
    path: string;
    line: number;
    category: string;
    message: string;
}

/**
 * Every fix that needs no model, to preview and apply together, for the findings of a saved analysis of the
 * project or for the findings listed (which are fixed in the project's files as they are now).
 */
export function suggestAllFixes(
    projectId: string,
    findings: { analysis_id: string } | { issues: FixIssueRef[] },
    signal?: AbortSignal
): Promise<{ edits: FixEdit[] }> {
    return request<{ edits: FixEdit[] }>("POST", `/projects/${encodeURIComponent(projectId)}/fixes/suggest-all`, {
        ...jsonBody(findings),
        signal,
    });
}

/** What the edits would do to the project's current files, applied in order. Nothing is changed. */
export function previewFix(projectId: string, edits: FixEdit[], signal?: AbortSignal): Promise<FixPreview> {
    return request<FixPreview>("POST", `/projects/${encodeURIComponent(projectId)}/fixes/preview`, {
        ...jsonBody({ edits }),
        signal,
    });
}

export interface ApplyFixInput {
    edits: FixEdit[];
    /** The preview's `head_id`; refused when the project has moved on since. */
    expected_head: string | null;
    message?: string;
    analysis_id?: string;
}

/** Applies the edits together and saves the result as one new "fix" version of the project. */
export function applyFix(projectId: string, input: ApplyFixInput): Promise<VersionNode> {
    return request<VersionNode>("POST", `/projects/${encodeURIComponent(projectId)}/fixes/apply`, jsonBody(input));
}

// ---------------------------------------------------------------- report export

export interface ReportFile {
    blob: Blob;
    filename: string;
}

/**
 * A saved analysis as a Markdown report. Fetched here rather than through a plain link so the sign-in token
 * goes with it, and so an error response is reported instead of being downloaded as if it were the report.
 */
export async function fetchAnalysisReport(analysisId: string, signal?: AbortSignal): Promise<ReportFile> {
    const path = `/analyses/${encodeURIComponent(analysisId)}/export?format=md`;
    const response = await send("GET", path, { signal });
    if (!response.ok) {
        return parseResponse<never>(response, "The export failed");
    }
    // A success that isn't the report (a misconfigured host answering with a web page) must not be saved as one.
    if (!response.headers.get("Content-Type")?.startsWith("text/markdown")) {
        throw new Error("The server didn't return a report. Please try again.");
    }

    let blob: Blob;
    try {
        blob = await response.blob();
    } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
            throw caught;
        }
        throw new Error("The download was interrupted. Please try again.");
    }

    const named = /filename="(verify-report-[0-9a-f-]+\.md)"/.exec(response.headers.get("Content-Disposition") ?? "");
    return { blob, filename: named?.[1] ?? `verify-report-${analysisId.replace(/[^0-9a-f-]/gi, "")}.md` };
}
