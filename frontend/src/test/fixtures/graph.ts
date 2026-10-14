import type { FileReview, GraphEdge, GraphNode, ProjectFindings, ProjectGraph, ProjectIssue } from "@/lib/api";

export function node(path: string, counts: Partial<GraphNode["issue_counts"]> = {}): GraphNode {
    return {
        path,
        language: "python",
        line_count: 10,
        function_count: 1,
        class_count: 0,
        max_complexity: 1,
        issue_counts: { error: 0, warning: 0, info: 0, ...counts },
    };
}

export function edge(source: string, target: string, names: string[] = []): GraphEdge {
    return { source, target, kind: "static", names, line: 1 };
}

export function graphOf(
    paths: string[],
    edges: GraphEdge[] = [],
    extra: Partial<Pick<ProjectGraph, "cycles" | "unresolved">> = {}
): ProjectGraph {
    return {
        nodes: paths.map((path) => node(path)),
        edges,
        cycles: extra.cycles ?? [],
        clusters: paths.map((path) => [path]),
        unresolved: extra.unresolved ?? {},
    };
}

export function projectIssue(overrides: Partial<ProjectIssue> = {}): ProjectIssue {
    return {
        severity: "info",
        category: "duplication",
        message: "Identical function bodies.",
        suggestion: null,
        files: ["a.py", "b.py"],
        origin: "static",
        ...overrides,
    };
}

export function findings(overrides: Partial<ProjectFindings> = {}): ProjectFindings {
    return {
        summary: null,
        stats: { total_files: 2, failed_files: 0, total_issues: 0, issues_by_severity: {}, issues_by_category: {} },
        issues: [],
        ...overrides,
    };
}

export function fileReview(path: string, overrides: Partial<FileReview> = {}): FileReview {
    return { path, language: "python", status: "ok", error: null, summary: "Fine.", issues: [], ...overrides };
}
