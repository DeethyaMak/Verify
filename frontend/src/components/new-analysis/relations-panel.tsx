import { DependencyGraph } from "@/components/new-analysis/dependency-graph";
import { RelationsList } from "@/components/new-analysis/relations-list";
import type { ProjectGraph } from "@/lib/api";

function plural(count: number, word: string) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** How the uploaded files import each other. Hidden when there is nothing to show. */
export function RelationsPanel({ graph }: { graph: ProjectGraph | null | undefined }) {
    if (!graph) {
        return null;
    }
    const hasUnresolved = Object.keys(graph.unresolved).length > 0;
    if (graph.edges.length === 0 && !hasUnresolved) {
        return null;
    }

    return (
        <section data-testid="relations-panel" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="text-[17px] font-medium text-foreground">File relationships</h2>
                <span className="text-xs text-subtle">
                    {plural(graph.edges.length, "import")} between files
                    {graph.cycles.length > 0 ? ` · ${plural(graph.cycles.length, "circular group")}` : ""}
                </span>
            </div>
            {graph.edges.length > 0 ? <DependencyGraph graph={graph} /> : null}
            <RelationsList graph={graph} />
        </section>
    );
}
