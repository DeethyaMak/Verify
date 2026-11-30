import { layoutVersions } from "@/lib/version-tree";
import { version } from "@/test/fixtures/versions";

const chain = (...ids: string[]) =>
    ids.map((id, index) => version({ id, parent_id: index === 0 ? null : ids[index - 1] }));

describe("layoutVersions", () => {
    it("is empty for no versions", () => {
        expect(layoutVersions([])).toEqual({ rows: [], laneCount: 0 });
    });

    it("puts a straight history in one lane, newest first", () => {
        const { rows, laneCount } = layoutVersions(chain("v1", "v2", "v3"));

        expect(rows.map((row) => [row.version.id, row.lane])).toEqual([["v3", 0], ["v2", 0], ["v1", 0]]);
        expect(laneCount).toBe(1);
    });

    it("gives each side of a fork its own lane and joins them at the shared parent", () => {
        const { rows, laneCount } = layoutVersions([
            version({ id: "v1" }),
            version({ id: "v2", parent_id: "v1" }),
            version({ id: "v3", parent_id: "v1" }),
        ]);

        const byId = Object.fromEntries(rows.map((row) => [row.version.id, row]));
        expect([byId.v3.lane, byId.v2.lane, byId.v1.lane]).toEqual([0, 1, 0]);
        expect(laneCount).toBe(2);
        // Both lanes are heading for v1 when it is reached, and neither is left over afterwards.
        expect(byId.v1.before).toEqual(["v1", "v1"]);
        expect(byId.v1.after).toEqual([]);
    });

    it("keeps a branch's lane running past versions on the other branch", () => {
        const { rows } = layoutVersions([
            version({ id: "v1" }),
            version({ id: "v2", parent_id: "v1" }),
            version({ id: "v3", parent_id: "v2" }),
            version({ id: "v4", parent_id: "v1" }),
            version({ id: "v5", parent_id: "v4" }),
        ]);

        // Newest first: v5, v4 on lane 0; v3, v2 on lane 1; v1 where they meet.
        expect(rows.map((row) => [row.version.id, row.lane])).toEqual([["v5", 0], ["v4", 0], ["v3", 1], ["v2", 1], ["v1", 0]]);
        const v3 = rows[2];
        expect(v3.before).toEqual(["v1"]); // the other branch passes by, still heading for v1
        expect(v3.after).toEqual(["v1", "v2"]); // and v3 opens a lane heading for its own parent
    });

    it("reuses a lane once its branch has ended", () => {
        const { laneCount } = layoutVersions([
            version({ id: "v1" }),
            version({ id: "v2", parent_id: "v1" }),
            version({ id: "v3", parent_id: "v1" }),
            version({ id: "v4", parent_id: "v1" }),
        ]);

        expect(laneCount).toBe(3); // three children of v1 are three lanes...
        expect(layoutVersions(chain("a", "b")).laneCount).toBe(1); // ...but a chain never grows
    });

    it("treats a version whose parent is missing as a root", () => {
        const { rows } = layoutVersions([version({ id: "v2", parent_id: "gone" })]);

        expect(rows[0].lane).toBe(0);
        expect(rows[0].after).toEqual(["gone"]); // the line is drawn down; nothing ever claims it
    });
});
