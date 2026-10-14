import { useId, useMemo } from "react";
import type { GraphNode, IssueCounts, ProjectGraph } from "@/lib/api";
import { jumpToFile } from "@/lib/file-anchor";
import { layoutGraph, NODE_HEIGHT, NODE_WIDTH } from "@/lib/graph-layout";

type Worst = "error" | "warning" | "info" | "none";

const NODE_STROKE: Record<Worst, string> = {
    error: "stroke-destructive",
    warning: "stroke-warning",
    info: "stroke-brand",
    none: "stroke-line",
};

function worstSeverity(counts: IssueCounts): Worst {
    return counts.error > 0 ? "error" : counts.warning > 0 ? "warning" : counts.info > 0 ? "info" : "none";
}

function describeCounts(counts: IssueCounts): string {
    const parts = [
        counts.error > 0 ? `${counts.error} error${counts.error === 1 ? "" : "s"}` : null,
        counts.warning > 0 ? `${counts.warning} warning${counts.warning === 1 ? "" : "s"}` : null,
        counts.info > 0 ? `${counts.info} info` : null,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : "no issues";
}

function truncate(text: string, max: number): string {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function splitPath(path: string): { name: string; folder: string } {
    const slash = path.lastIndexOf("/");
    return slash === -1 ? { name: path, folder: "" } : { name: path.slice(slash + 1), folder: path.slice(0, slash) };
}

/**
 * Import graph drawn as SVG. A file sits to the left of the files it imports, circular imports are
 * dashed and red, and each file's outline shows the worst severity found in it. Selecting a file
 * jumps to its results. The same information is available as text in RelationsList.
 */
export function DependencyGraph({ graph }: { graph: ProjectGraph }) {
    const layout = useMemo(() => layoutGraph(graph), [graph]);
    const markerId = useId().replace(/:/g, "");
    const nodeByPath = new Map<string, GraphNode>(graph.nodes.map((node) => [node.path, node]));

    return (
        <div className="flex flex-col gap-2">
            <div className="overflow-x-auto rounded-lg border border-line bg-canvas">
                <svg
                    data-testid="dependency-graph"
                    role="group"
                    aria-label="Import graph: each arrow points from a file to a file it imports"
                    width={layout.width}
                    height={layout.height}
                    viewBox={`0 0 ${layout.width} ${layout.height}`}
                >
                    <defs>
                        <marker id={`${markerId}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                            <path d="M 0 0 L 10 5 L 0 10 z" className="fill-subtle" />
                        </marker>
                        <marker id={`${markerId}-cycle`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                            <path d="M 0 0 L 10 5 L 0 10 z" className="fill-destructive" />
                        </marker>
                    </defs>

                    {layout.edges.map((edge) => {
                        const names = graph.edges.find((e) => e.source === edge.source && e.target === edge.target)?.names ?? [];
                        return (
                            <path
                                key={`${edge.source}>${edge.target}`}
                                data-testid="graph-edge"
                                data-cycle={edge.inCycle}
                                d={edge.d}
                                fill="none"
                                strokeWidth={1.5}
                                strokeDasharray={edge.inCycle ? "5 4" : undefined}
                                className={edge.inCycle ? "stroke-destructive" : "stroke-subtle"}
                                markerEnd={`url(#${markerId}-${edge.inCycle ? "cycle" : "arrow"})`}
                            >
                                <title>
                                    {edge.source} imports {edge.target}
                                    {names.length > 0 ? ` (${names.join(", ")})` : ""}
                                    {edge.inCycle ? " — circular" : ""}
                                </title>
                            </path>
                        );
                    })}

                    {layout.nodes.map((placed) => {
                        const node = nodeByPath.get(placed.path);
                        if (!node) {
                            return null;
                        }
                        const { name, folder } = splitPath(node.path);
                        const importsCount = graph.edges.filter((edge) => edge.source === node.path).length;
                        const importedByCount = graph.edges.filter((edge) => edge.target === node.path).length;
                        const counts = describeCounts(node.issue_counts);
                        const activate = () => jumpToFile(node.path);

                        return (
                            <g
                                key={node.path}
                                data-testid="graph-node"
                                data-path={node.path}
                                transform={`translate(${placed.x} ${placed.y})`}
                                role="button"
                                tabIndex={0}
                                aria-label={`${node.path}: ${counts}. Imports ${importsCount}, imported by ${importedByCount}. Activate to jump to its results.`}
                                className="cursor-pointer focus-visible:outline-none"
                                onClick={activate}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter" || event.key === " ") {
                                        event.preventDefault();
                                        activate();
                                    }
                                }}
                            >
                                <title>{node.path}</title>
                                <rect
                                    width={NODE_WIDTH}
                                    height={NODE_HEIGHT}
                                    rx={8}
                                    strokeWidth={worstSeverity(node.issue_counts) === "none" ? 1 : 2}
                                    className={`fill-surface-raised ${NODE_STROKE[worstSeverity(node.issue_counts)]}`}
                                />
                                <text x={12} y={19} fontSize={12} className="fill-foreground font-mono">
                                    {truncate(name, 24)}
                                </text>
                                <text x={12} y={33} fontSize={10} className="fill-subtle font-mono">
                                    {truncate(folder || node.language, 28)}
                                </text>
                                <text x={12} y={46} fontSize={10} className="fill-subtle">
                                    {counts}
                                </text>
                            </g>
                        );
                    })}
                </svg>
            </div>

            <ul aria-label="Graph legend" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-subtle">
                <li>Arrow: imports</li>
                <li className="text-destructive">Dashed red: circular import</li>
                <li>Outline: worst severity (red error, amber warning, purple info)</li>
            </ul>
        </div>
    );
}
