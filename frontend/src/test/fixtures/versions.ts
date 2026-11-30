import type { VersionDetail, VersionNode } from "@/lib/api";

export function version(overrides: Partial<VersionNode> = {}): VersionNode {
    return {
        id: "v1",
        parent_id: null,
        source: "upload",
        message: "Added a.py",
        created_at: "2026-01-02T10:00:00+00:00",
        file_count: 1,
        files_changed: 1,
        added: 3,
        removed: 0,
        is_head: false,
        analysis: null,
        ...overrides,
    };
}

export function versionDetail(overrides: Partial<VersionDetail> = {}): VersionDetail {
    return {
        ...version(),
        files: [
            { path: "a.py", status: "modified", added: 2, removed: 1, size: 120 },
            { path: "b.py", status: "unchanged", added: 0, removed: 0, size: 2048 },
        ],
        ...overrides,
    };
}

/** v1 is the root; v2 and v3 both grew from it, and v3 is where the project is now. */
export function branchedTree() {
    return {
        head_id: "v3",
        versions: [
            version({ id: "v1", message: "Added a.py, b.py" }),
            version({ id: "v2", parent_id: "v1", message: "Updated a.py", source: "fix" }),
            version({ id: "v3", parent_id: "v1", message: "Deleted b.py", source: "manual", is_head: true }),
        ],
    };
}
