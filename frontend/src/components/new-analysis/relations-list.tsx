import type { ProjectGraph } from "@/lib/api";
import { jumpToFile } from "@/lib/file-anchor";

function FileLink({ path }: { path: string }) {
    return (
        <button
            type="button"
            onClick={() => jumpToFile(path)}
            className="font-mono text-brand-cool underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
            {path}
        </button>
    );
}

/** The graph as readable text: who imports whom, which imports are circular, and which targets are missing. */
export function RelationsList({ graph }: { graph: ProjectGraph }) {
    const cycleOf = new Map<string, number>();
    graph.cycles.forEach((cycle, index) => cycle.forEach((path) => cycleOf.set(path, index)));
    const unresolved = Object.entries(graph.unresolved);

    return (
        <div className="flex flex-col gap-3">
            {graph.edges.length === 0 ? (
                <p className="text-sm text-muted-foreground">No imports between the uploaded files.</p>
            ) : (
                <ul aria-label="Imports between files" className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                    {graph.edges.map((edge) => {
                        const circular = cycleOf.has(edge.source) && cycleOf.get(edge.source) === cycleOf.get(edge.target);
                        return (
                            <li key={`${edge.source}>${edge.target}>${edge.kind}`} data-testid="relation" className="flex flex-wrap items-center gap-x-2">
                                <FileLink path={edge.source} />{" "}
                                <span>imports</span>{" "}
                                <FileLink path={edge.target} />
                                {edge.names.length > 0 ? <span className="text-subtle"> ({edge.names.join(", ")})</span> : null}
                                {circular ? (
                                    <span className="rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-destructive">
                                        circular
                                    </span>
                                ) : null}
                            </li>
                        );
                    })}
                </ul>
            )}

            {unresolved.length > 0 ? (
                <div data-testid="relations-unresolved" className="text-sm text-muted-foreground">
                    <p className="font-medium">Imports of files that were not uploaded:</p>
                    <ul className="mt-1 flex flex-col gap-1">
                        {unresolved.map(([path, specifiers]) => (
                            <li key={path}>
                                <FileLink path={path} /> <span className="text-subtle">→ {specifiers.join(", ")}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : null}
        </div>
    );
}
