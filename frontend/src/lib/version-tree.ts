import type { VersionNode } from "@/lib/api";

/** One row of the version graph, newest first. Lanes are columns; each holds the id of the version it is
 * heading towards (its parent), or null when free. */
export interface GraphRow {
    version: VersionNode;
    lane: number;
    /** Lane contents entering this row from above, and leaving it below. */
    before: (string | null)[];
    after: (string | null)[];
}

export interface GraphLayout {
    rows: GraphRow[];
    laneCount: number;
}

/**
 * Lays versions out like `git log --graph`: newest first, each branch in its own column, and a column
 * freed (then reused) once its branch meets the version it grew from. `versions` comes oldest first, so
 * every parent is placed after all of its children.
 */
export function layoutVersions(versions: VersionNode[]): GraphLayout {
    const active: (string | null)[] = [];
    const rows: GraphRow[] = [];
    let laneCount = 0;

    for (const version of [...versions].reverse()) {
        const before = [...active];

        let lane = active.indexOf(version.id);
        if (lane === -1) {
            lane = active.indexOf(null);
            if (lane === -1) lane = active.length;
        }
        // Every column heading here (one per child) ends at this version.
        for (let i = 0; i < active.length; i++) {
            if (active[i] === version.id) active[i] = null;
        }
        active[lane] = version.parent_id;
        while (active.length > 0 && active[active.length - 1] === null) active.pop();

        rows.push({ version, lane, before, after: [...active] });
        laneCount = Math.max(laneCount, before.length, active.length, lane + 1);
    }
    return { rows, laneCount };
}
