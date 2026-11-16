import { useMemo, useState } from "react";

import { ErrorNotice, LoadingNotice } from "@/components/history/page-frame";
import { VersionDetail } from "@/components/projects/version-detail";
import { VersionGraph } from "@/components/projects/version-graph";
import { listVersions } from "@/lib/api";
import { formatTimestamp } from "@/lib/formatting";
import { useLoad } from "@/lib/use-load";
import { layoutVersions } from "@/lib/version-tree";

export interface VersionsSectionProps {
    projectId: string;
    /** Changes whenever the project's files may have changed, so the tree is fetched again. */
    refreshKey: number;
    /** Called after a version was restored, so the page can reload the project's files. */
    onRestored: () => void;
}

/** The project's version tree: every saved state of its files, with branches where history diverged. */
export function VersionsSection({ projectId, refreshKey, onRestored }: VersionsSectionProps) {
    const tree = useLoad((signal) => listVersions(projectId, signal), [projectId, refreshKey]);
    const [picked, setPicked] = useState<string | null>(null);

    const versions = tree.data?.versions;
    const layout = useMemo(() => layoutVersions(versions ?? []), [versions]);
    const selected = versions?.find((version) => version.id === (picked ?? tree.data?.head_id)) ?? null;

    return (
        <section aria-labelledby="project-versions-heading" className="flex flex-col gap-3">
            <h2 id="project-versions-heading" className="text-lg font-medium text-foreground">
                Versions
            </h2>
            {tree.error ? (
                <ErrorNotice message={tree.error} onRetry={tree.reload} />
            ) : !tree.data ? (
                <LoadingNotice />
            ) : tree.data.versions.length === 0 ? (
                <p className="text-sm text-subtle">No versions yet. Adding files saves the first one.</p>
            ) : (
                <div className="grid items-start gap-4 lg:grid-cols-2">
                    <VersionGraph
                        rows={layout.rows}
                        laneCount={layout.laneCount}
                        selectedId={selected?.id ?? null}
                        onSelect={setPicked}
                        formatTime={formatTimestamp}
                    />
                    {selected && (
                        <VersionDetail
                            key={selected.id}
                            projectId={projectId}
                            version={selected}
                            onRestored={() => {
                                setPicked(null);
                                onRestored();
                            }}
                        />
                    )}
                </div>
            )}
        </section>
    );
}
