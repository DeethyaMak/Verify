import type { AnalysisSummary, Project, ProjectDetail } from "@/lib/api";

export function analysis(overrides: Partial<AnalysisSummary> = {}): AnalysisSummary {
    return {
        id: "an-1",
        created_at: "2026-01-02T10:00:00+00:00",
        source_kind: "files",
        file_count: 2,
        project_id: null,
        project_name: null,
        primary_goal: null,
        framework: null,
        total_issues: 3,
        failed_files: 0,
        issues_by_severity: { error: 1, info: 2 },
        ...overrides,
    };
}

export function project(overrides: Partial<Project> = {}): Project {
    return {
        id: "pr-1",
        name: "Auth Service",
        primary_goal: "Security",
        framework: "Python / FastAPI",
        created_at: "2026-01-01T10:00:00+00:00",
        updated_at: "2026-01-02T10:00:00+00:00",
        file_count: 2,
        analysis_count: 1,
        ...overrides,
    };
}

export function projectDetail(overrides: Partial<ProjectDetail> = {}): ProjectDetail {
    return {
        ...project(),
        files: [
            { path: "src/a.py", language: "python", size: 120, updated_at: null },
            { path: "b.py", language: "python", size: 2048, updated_at: null },
        ],
        ...overrides,
    };
}
