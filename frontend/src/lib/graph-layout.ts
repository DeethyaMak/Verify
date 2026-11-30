import type { ProjectGraph } from "@/lib/api";

export interface LayoutNode {
    path: string;
    layer: number;
    x: number;
    y: number;
}

export interface LayoutEdge {
    source: string;
    target: string;
    inCycle: boolean;
    /** SVG path data from the importing file to the imported file. */
    d: string;
}

export interface GraphLayout {
    nodes: LayoutNode[];
    edges: LayoutEdge[];
    width: number;
    height: number;
}

export const NODE_WIDTH = 190;
export const NODE_HEIGHT = 54;
const COLUMN_GAP = 84;
const ROW_GAP = 18;
const PADDING = 20;
const LOOP = 34;

/**
 * Layered left-to-right layout: a file sits to the left of the files it imports. Files that import
 * each other (a cycle) share one column, with their edges drawn as loops on the right. Pure and
 * deterministic, so the same graph always lays out the same way.
 */
export function layoutGraph(graph: Pick<ProjectGraph, "nodes" | "edges" | "cycles">): GraphLayout {
    const paths = graph.nodes.map((node) => node.path).sort();

    // Collapse each cycle into one group so what remains is acyclic and can be layered.
    const groupOf = new Map<string, string>(paths.map((path) => [path, path]));
    graph.cycles.forEach((cycle, index) => cycle.forEach((path) => groupOf.set(path, `cycle:${index}`)));

    const successors = new Map<string, Set<string>>();
    const indegree = new Map<string, number>();
    for (const group of new Set(groupOf.values())) {
        successors.set(group, new Set());
        indegree.set(group, 0);
    }
    for (const edge of graph.edges) {
        const from = groupOf.get(edge.source);
        const to = groupOf.get(edge.target);
        if (from === undefined || to === undefined || from === to || successors.get(from)!.has(to)) {
            continue;
        }
        successors.get(from)!.add(to);
        indegree.set(to, indegree.get(to)! + 1);
    }

    // Longest-path layering (Kahn's algorithm): every import points strictly rightwards.
    const layerOfGroup = new Map<string, number>();
    const queue = [...indegree].filter(([, degree]) => degree === 0).map(([group]) => group).sort();
    queue.forEach((group) => layerOfGroup.set(group, 0));
    while (queue.length > 0) {
        const group = queue.shift()!;
        for (const next of [...successors.get(group)!].sort()) {
            layerOfGroup.set(next, Math.max(layerOfGroup.get(next) ?? 0, layerOfGroup.get(group)! + 1));
            indegree.set(next, indegree.get(next)! - 1);
            if (indegree.get(next) === 0) {
                queue.push(next);
            }
        }
    }

    const layerOf = (path: string) => layerOfGroup.get(groupOf.get(path)!) ?? 0;
    const layerCount = Math.max(0, ...paths.map(layerOf)) + 1;
    const columns: string[][] = Array.from({ length: layerCount }, () => []);
    paths.forEach((path) => columns[layerOf(path)].push(path));

    // One top-down pass to reduce crossings: order each column by where its importers sit.
    const position = new Map<string, number>();
    columns[0].forEach((path, index) => position.set(path, columns[0].length > 1 ? index / (columns[0].length - 1) : 0.5));
    for (let layer = 1; layer < layerCount; layer++) {
        const average = (path: string) => {
            const importers = graph.edges.filter((edge) => edge.target === path && position.has(edge.source));
            return importers.length === 0
                ? Number.POSITIVE_INFINITY
                : importers.reduce((sum, edge) => sum + position.get(edge.source)!, 0) / importers.length;
        };
        columns[layer].sort((a, b) => average(a) - average(b) || a.localeCompare(b));
        columns[layer].forEach((path, index) =>
            position.set(path, columns[layer].length > 1 ? index / (columns[layer].length - 1) : 0.5)
        );
    }

    const tallest = Math.max(...columns.map((column) => column.length));
    const columnHeight = (count: number) => count * NODE_HEIGHT + (count - 1) * ROW_GAP;
    const coordinates = new Map<string, LayoutNode>();
    columns.forEach((column, layer) => {
        const top = PADDING + (columnHeight(tallest) - columnHeight(column.length)) / 2;
        column.forEach((path, index) => {
            coordinates.set(path, {
                path,
                layer,
                x: PADDING + layer * (NODE_WIDTH + COLUMN_GAP),
                y: top + index * (NODE_HEIGHT + ROW_GAP),
            });
        });
    });

    const edges: LayoutEdge[] = [];
    let hasLoop = false;
    for (const edge of graph.edges) {
        const from = coordinates.get(edge.source);
        const to = coordinates.get(edge.target);
        if (!from || !to) {
            continue;
        }
        const inCycle = groupOf.get(edge.source) === groupOf.get(edge.target) && groupOf.get(edge.source)!.startsWith("cycle:");
        const startY = from.y + NODE_HEIGHT / 2;
        const endY = to.y + NODE_HEIGHT / 2;

        if (to.layer > from.layer) {
            const startX = from.x + NODE_WIDTH;
            const reach = (to.x - startX) / 2;
            edges.push({
                source: edge.source,
                target: edge.target,
                inCycle,
                d: `M ${startX} ${startY} C ${startX + reach} ${startY} ${to.x - reach} ${endY} ${to.x} ${endY}`,
            });
        } else {
            // Same column (a cycle): loop out to the right. The return trip bulges further so the pair stays distinct.
            hasLoop = true;
            const rightX = from.x + NODE_WIDTH;
            const bulge = startY < endY ? LOOP : LOOP * 1.9;
            edges.push({
                source: edge.source,
                target: edge.target,
                inCycle,
                d: `M ${rightX} ${startY} C ${rightX + bulge} ${startY} ${rightX + bulge} ${endY} ${rightX} ${endY}`,
            });
        }
    }

    return {
        nodes: [...coordinates.values()],
        edges,
        width: PADDING * 2 + layerCount * NODE_WIDTH + (layerCount - 1) * COLUMN_GAP + (hasLoop ? LOOP * 1.9 : 0),
        height: PADDING * 2 + columnHeight(tallest),
    };
}
