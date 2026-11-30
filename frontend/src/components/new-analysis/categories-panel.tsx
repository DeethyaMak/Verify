import { cn } from "@/lib/utils";

interface CategoryStat {
    name: string;
    count: number;
    /** Share of the bar filled, as a percentage; purely a static visual, not a computed ratio. */
    share: number;
    barClassName: string;
    dotClassName: string;
}

const CATEGORIES: CategoryStat[] = [
    { name: "Security", count: 8, share: 100, barClassName: "bg-destructive", dotClassName: "bg-destructive" },
    { name: "Reliability", count: 6, share: 75, barClassName: "bg-warning", dotClassName: "bg-warning" },
    { name: "Maintainability", count: 5, share: 62, barClassName: "bg-brand", dotClassName: "bg-brand" },
    { name: "Performance", count: 3, share: 37, barClassName: "bg-brand-cool", dotClassName: "bg-brand-cool" },
    { name: "Standards", count: 2, share: 25, barClassName: "bg-success", dotClassName: "bg-success" },
];

const TOTAL = CATEGORIES.reduce((sum, category) => sum + category.count, 0);

/**
 * Static placeholder panel (FE-05D Subtask 5) matching
 * docs/issues/Verify — Results Dashboard.png. There is no real category
 * analytics data/logic yet (see ticket Out of Scope) — the categories,
 * counts, and coverage figure below are fixed sample data, and the panel
 * says so explicitly so it can't be mistaken for live analytics.
 */
export function CategoriesPanel() {
    return (
        <section
            aria-labelledby="categories-heading"
            className="flex flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4"
        >
            <div className="flex items-center justify-between gap-3">
                <h2 id="categories-heading" className="text-base font-medium text-foreground">
                    Categories
                </h2>
                <span className="font-mono text-xs text-subtle">{TOTAL} total</span>
            </div>
            <ul className="flex flex-col gap-3">
                {CATEGORIES.map((category) => (
                    <li key={category.name} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-sm text-foreground">
                            <span className="flex items-center gap-2">
                                <span className={cn("size-1.5 rounded-full", category.dotClassName)} aria-hidden="true" />
                                {category.name}
                            </span>
                            <span>{category.count}</span>
                        </div>
                        <div className="h-1 rounded-full bg-line" aria-hidden="true">
                            <div
                                className={cn("h-1 rounded-full", category.barClassName)}
                                style={{ width: `${category.share}%` }}
                            />
                        </div>
                    </li>
                ))}
            </ul>
            <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-subtle">
                <span>Review coverage</span>
                <span>96%</span>
            </div>
            <p className="text-xs text-subtle">Preview data only, not yet connected to real category analytics.</p>
        </section>
    );
}
