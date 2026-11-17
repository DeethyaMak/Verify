import { useState } from "react";
import { Link } from "react-router-dom";

import { AnalysisList } from "@/components/history/analysis-list";
import { ErrorNotice, LoadingNotice, PageFrame } from "@/components/history/page-frame";
import { Button } from "@/components/ui/button";
import { deleteAnalysis, listAnalyses, listProjects, type AnalysisSummary } from "@/lib/api";
import { useLoad } from "@/lib/use-load";

const PAGE_SIZE = 20;
const ALL = "";

/** Every analysis the signed-in user has saved, newest first, with an optional project filter. */
export function HistoryPage() {
    const [filter, setFilter] = useState(ALL);
    const [extra, setExtra] = useState<AnalysisSummary[]>([]);
    const [loadingMore, setLoadingMore] = useState(false);
    const [moreError, setMoreError] = useState<string | null>(null);

    const projects = useLoad((signal) => listProjects(signal), []);
    const firstPage = useLoad(
        (signal) => listAnalyses({ projectId: filter || undefined, limit: PAGE_SIZE }, signal),
        [filter]
    );

    const changeFilter = (value: string) => {
        setFilter(value);
        setExtra([]);
        setMoreError(null);
    };

    const items = [...(firstPage.data?.items ?? []), ...extra];
    const total = firstPage.data?.total ?? 0;

    const loadMore = async () => {
        setLoadingMore(true);
        setMoreError(null);
        try {
            const page = await listAnalyses({ projectId: filter || undefined, limit: PAGE_SIZE, offset: items.length });
            setExtra((current) => [...current, ...page.items]);
        } catch (caught) {
            setMoreError(caught instanceof Error ? caught.message : "Could not load more.");
        } finally {
            setLoadingMore(false);
        }
    };

    const remove = async (id: string) => {
        await deleteAnalysis(id);
        setExtra((current) => current.filter((item) => item.id !== id));
        firstPage.reload();
    };

    return (
        <PageFrame
            data-testid="history-page"
            title="History"
            subtitle="Past analyses and their feedback."
            actions={
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="history-filter" className="text-sm font-medium text-muted-foreground">
                        Project
                    </label>
                    <select
                        id="history-filter"
                        value={filter}
                        onChange={(event) => changeFilter(event.target.value)}
                        className="h-10 min-w-48 rounded-md border border-line bg-surface-raised px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                        <option value={ALL}>All analyses</option>
                        <option value="none">No project</option>
                        {(projects.data ?? []).map((project) => (
                            <option key={project.id} value={project.id}>
                                {project.name}
                            </option>
                        ))}
                    </select>
                </div>
            }
        >
            {firstPage.error ? (
                <ErrorNotice message={firstPage.error} onRetry={firstPage.reload} />
            ) : firstPage.loading && items.length === 0 ? (
                <LoadingNotice />
            ) : items.length === 0 ? (
                <div className="flex flex-col items-start gap-3">
                    <p className="text-sm text-subtle">
                        {filter ? "No analyses here yet." : "You have no saved analyses yet. Run one and it will show up here."}
                    </p>
                    <Button asChild>
                        <Link to="/new-analysis">New analysis</Link>
                    </Button>
                </div>
            ) : (
                <>
                    <AnalysisList items={items} onDelete={remove} />
                    {moreError && <ErrorNotice message={moreError} />}
                    {items.length < total && (
                        <div>
                            <Button variant="outline" onClick={() => void loadMore()} disabled={loadingMore}>
                                {loadingMore ? "Loading…" : "Load more"}
                            </Button>
                        </div>
                    )}
                </>
            )}
        </PageFrame>
    );
}
