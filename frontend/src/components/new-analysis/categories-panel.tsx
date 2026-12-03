import { cn } from "@/lib/utils";

/** A colour per category id; related ones share one. */
const CATEGORY_COLORS: Record<string, string> = {
    security: "bg-destructive",
    logic: "bg-warning",
    performance: "bg-brand-cool",
    complexity: "bg-brand",
    dependencies: "bg-brand",
    duplication: "bg-brand",
    architecture: "bg-brand",
    consistency: "bg-brand",
    naming: "bg-success",
    style: "bg-success",
    best_practice: "bg-success",
};

/** "best_practice" -> "Best Practice". The backend sends ids; the wording is the frontend's. */
function categoryLabel(id: string): string {
    return id
        .split("_")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
}

export interface CategoriesPanelProps {
    /** The backend's totals (`issuesByCategory`). Left out when the result has none. */
    counts?: Record<string, number>;
}

/** Findings per category, largest first (FE-05D layout, BE-RESULTS-04 data). Empty categories are left out. */
export function CategoriesPanel({ counts }: CategoriesPanelProps) {
    const categories = Object.entries(counts ?? {})
        .filter(([, count]) => count > 0)
        .sort(([a, first], [b, second]) => second - first || a.localeCompare(b));
    const total = categories.reduce((sum, [, count]) => sum + count, 0);
    const largest = categories[0]?.[1] ?? 0;

    return (
        <section
            aria-labelledby="categories-heading"
            data-testid="categories-panel"
            className="flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4"
        >
            <div className="flex items-center justify-between gap-3">
                <h2 id="categories-heading" className="text-base font-medium text-foreground">
                    Categories
                </h2>
                {counts ? <span className="font-mono text-xs text-subtle">{total} total</span> : null}
            </div>
            {!counts ? (
                <p className="text-sm text-subtle">Category totals aren&apos;t available for this result.</p>
            ) : categories.length === 0 ? (
                <p className="text-sm text-subtle">No findings to categorize.</p>
            ) : (
                <ul className="flex flex-col gap-3">
                    {categories.map(([id, count]) => {
                        const color = CATEGORY_COLORS[id] ?? "bg-subtle";
                        return (
                            <li key={id} data-testid={`category-${id}`} className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between text-sm text-foreground">
                                    <span className="flex items-center gap-2">
                                        <span className={cn("size-1.5 rounded-full", color)} aria-hidden="true" />
                                        {categoryLabel(id)}
                                    </span>
                                    <span>{count}</span>
                                </div>
                                <div className="h-1 rounded-full bg-line" aria-hidden="true">
                                    <div
                                        className={cn("h-1 rounded-full", color)}
                                        style={{ width: `${(count / largest) * 100}%` }}
                                    />
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
            <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-subtle">
                <span>Review coverage</span>
                <span>Not measured yet</span>
            </div>
        </section>
    );
}
