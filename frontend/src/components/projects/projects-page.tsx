import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { ErrorNotice, LoadingNotice, PageFrame } from "@/components/history/page-frame";
import { ProjectForm } from "@/components/projects/project-form";
import { Button } from "@/components/ui/button";
import { createProject, listProjects } from "@/lib/api";
import { formatTimestamp } from "@/lib/formatting";
import { useLoad } from "@/lib/use-load";

const PLURALS: Record<string, string> = { analysis: "analyses" };

function plural(count: number, word: string) {
    return `${count} ${count === 1 ? word : (PLURALS[word] ?? `${word}s`)}`;
}

/** The signed-in user's saved projects. */
export function ProjectsPage() {
    const navigate = useNavigate();
    const projects = useLoad((signal) => listProjects(signal), []);
    const [creating, setCreating] = useState(false);

    const items = projects.data ?? [];

    return (
        <PageFrame
            data-testid="projects-page"
            title="Projects"
            subtitle="Save files or a whole project, then re-run analyses on them."
            actions={!creating && <Button onClick={() => setCreating(true)}>New project</Button>}
        >
            {creating && (
                <ProjectForm
                    submitLabel="Create project"
                    onCancel={() => setCreating(false)}
                    onSubmit={async (values) => {
                        const project = await createProject(values);
                        navigate(`/projects/${project.id}`);
                    }}
                />
            )}

            {projects.error ? (
                <ErrorNotice message={projects.error} onRetry={projects.reload} />
            ) : projects.loading ? (
                <LoadingNotice />
            ) : items.length === 0 ? (
                !creating && <p className="text-sm text-subtle">No projects yet. Create one to start saving files.</p>
            ) : (
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((project) => (
                        <li key={project.id} data-testid="project-card">
                            <Link
                                to={`/projects/${project.id}`}
                                className="flex h-full flex-col gap-2 rounded-lg border border-line bg-surface-raised p-4 outline-none hover:border-brand focus-visible:ring-2 focus-visible:ring-brand"
                            >
                                <span className="break-words text-base font-medium text-foreground">{project.name}</span>
                                {(project.framework || project.primary_goal) && (
                                    <span className="text-xs text-subtle">
                                        {[project.framework, project.primary_goal].filter(Boolean).join(" · ")}
                                    </span>
                                )}
                                <span className="mt-auto pt-2 text-xs text-subtle">
                                    {plural(project.file_count, "file")} · {plural(project.analysis_count, "analysis")}
                                    <br />
                                    Updated {formatTimestamp(project.updated_at)}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </PageFrame>
    );
}
