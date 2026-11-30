import { layoutGraph, NODE_WIDTH } from "@/lib/graph-layout";
import { edge, graphOf } from "../fixtures/graph";

const byPath = (layout: ReturnType<typeof layoutGraph>) => Object.fromEntries(layout.nodes.map((n) => [n.path, n]));

describe("layoutGraph", () => {
    it("puts a file to the left of the files it imports, one column per step of a chain", () => {
        const layout = layoutGraph(graphOf(["a", "b", "c"], [edge("a", "b"), edge("b", "c")]));
        const n = byPath(layout);

        expect([n.a.layer, n.b.layer, n.c.layer]).toEqual([0, 1, 2]);
        expect(n.a.x).toBeLessThan(n.b.x);
        expect(n.b.x).toBeLessThan(n.c.x);
    });

    it("uses the longest path, so a file importing both a chain's ends sits after the whole chain", () => {
        const layout = layoutGraph(graphOf(["a", "b", "c"], [edge("a", "b"), edge("b", "c"), edge("a", "c")]));

        expect(byPath(layout).c.layer).toBe(2);
    });

    it("keeps unrelated files in the first column, stacked", () => {
        const n = byPath(layoutGraph(graphOf(["a", "b", "c"])));

        expect([n.a.layer, n.b.layer, n.c.layer]).toEqual([0, 0, 0]);
        expect(new Set([n.a.y, n.b.y, n.c.y]).size).toBe(3);
        expect(n.a.x).toBe(n.b.x);
    });

    it("centres a smaller column against the tallest one", () => {
        const n = byPath(layoutGraph(graphOf(["a", "b", "c"], [edge("a", "b"), edge("a", "c")])));

        expect(n.b.layer).toBe(1);
        expect((n.b.y + n.c.y) / 2).toBeCloseTo(n.a.y, 5);
    });

    it("draws edges from the importer's right side to the importee's left side", () => {
        const layout = layoutGraph(graphOf(["a", "b"], [edge("a", "b")]));
        const n = byPath(layout);

        expect(layout.edges).toHaveLength(1);
        expect(layout.edges[0].d.startsWith(`M ${n.a.x + NODE_WIDTH} `)).toBe(true);
        expect(layout.edges[0].d.endsWith(` ${n.b.x} ${n.b.y + 27}`)).toBe(true);
        expect(layout.edges[0].inCycle).toBe(false);
    });

    it("keeps files in a cycle in one column and marks only their edges as circular", () => {
        const layout = layoutGraph(
            graphOf(["a", "b", "c"], [edge("a", "b"), edge("b", "a"), edge("c", "a")], { cycles: [["a", "b"]] })
        );
        const n = byPath(layout);

        expect(n.a.layer).toBe(n.b.layer);
        expect(n.c.layer).toBe(0);
        expect(n.a.layer).toBe(1);
        expect(layout.edges.map((e) => [e.source, e.target, e.inCycle])).toEqual([
            ["a", "b", true],
            ["b", "a", true],
            ["c", "a", false],
        ]);
    });

    it("draws the two directions of a cycle as different loops on the right", () => {
        const layout = layoutGraph(graphOf(["a", "b"], [edge("a", "b"), edge("b", "a")], { cycles: [["a", "b"]] }));

        expect(layout.edges[0].d).not.toBe(layout.edges[1].d);
        expect(layout.edges.every((e) => e.d.startsWith(`M ${20 + NODE_WIDTH} `))).toBe(true);
    });

    it("reserves room on the right only when there are loops", () => {
        const plain = layoutGraph(graphOf(["a", "b"], [edge("a", "b")]));
        const looped = layoutGraph(graphOf(["a", "b"], [edge("a", "b"), edge("b", "a")], { cycles: [["a", "b"]] }));

        expect(plain.width).toBeGreaterThan(0);
        expect(looped.width).toBeGreaterThan(NODE_WIDTH + 40);
        expect(layoutGraph(graphOf(["a", "b"], [edge("a", "b")])).width).toBe(plain.width);
    });

    it("orders each column by where its importers sit, so edges cross less", () => {
        // Alphabetical order would put "a" above "z", but "z" is imported by the upper file.
        const layout = layoutGraph(graphOf(["s1", "s2", "z", "a"], [edge("s1", "z"), edge("s2", "a")]));
        const n = byPath(layout);

        expect(n.s1.y).toBeLessThan(n.s2.y);
        expect(n.z.y).toBeLessThan(n.a.y);
    });

    it("is deterministic regardless of the order nodes and edges arrive in", () => {
        const forward = layoutGraph(graphOf(["a", "b", "c", "d"], [edge("a", "b"), edge("a", "c"), edge("c", "d")]));
        const shuffled = layoutGraph(graphOf(["d", "c", "b", "a"], [edge("c", "d"), edge("a", "c"), edge("a", "b")]));

        expect(shuffled.nodes.slice().sort((x, y) => x.path.localeCompare(y.path))).toEqual(
            forward.nodes.slice().sort((x, y) => x.path.localeCompare(y.path))
        );
        expect(shuffled.width).toBe(forward.width);
        expect(shuffled.height).toBe(forward.height);
    });

    it("ignores edges that mention files missing from the graph", () => {
        const layout = layoutGraph(graphOf(["a"], [edge("a", "ghost")]));

        expect(layout.nodes.map((n) => n.path)).toEqual(["a"]);
        expect(layout.edges).toEqual([]);
    });

    it("lays out an empty graph without throwing", () => {
        expect(layoutGraph(graphOf([]))).toMatchObject({ nodes: [], edges: [] });
    });
});
