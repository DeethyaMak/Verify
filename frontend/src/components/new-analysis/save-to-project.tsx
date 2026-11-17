import { useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "@/components/auth/auth-context";
import { Button } from "@/components/ui/button";
import type { AnalysisDraft } from "@/lib/analysis";
import { createProject, listProjects, saveProjectFiles, type Project } from "@/lib/api";
import { getDefaultFileName } from "@/lib/languages";

const NEW_PROJECT = "new";

/** The files behind a draft: the uploaded files, or the pasted snippet as a file. */
function filesOf(draft: AnalysisDraft): File[] {
    if (draft.source === "files") {
        return draft.files;
    }
    return [new File([draft.code], getDefaultFileName(draft.language), { type: "text/plain" })];
}

/**
 * "Save to project" for the Results stage: stores the analyzed files in a project so they can be
 * re-analyzed later. Shown only to signed-in users.
 */
export function SaveToProject({ draft, onSaved }: { draft: AnalysisDraft; onSaved?: (projectId: string) => void }) {
    const { status } = useAuth();
    const [open, setOpen] = useState(false);
    const [projects, setProjects] = useState<Project[] | null>(null);
    // True while the user's projects are being fetched. The form opens only once they are in, so it never appears
    // as "new project" and then jumps to an existing one.
    const [loadingList, setLoadingList] = useState(false);
    const [choice, setChoice] = useState(NEW_PROJECT);
    const [newName, setNewName] = useState(draft.context?.projectName ?? "");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState<{ id: string; name: string; rejected: number } | null>(null);

    if (status !== "signed-in") {
        return null;
    }

    const show = async () => {
        setLoadingList(true);
        setError(null);
        try {
            const existing = await listProjects();
            setProjects(existing);
            setChoice(existing.length > 0 ? existing[0].id : NEW_PROJECT);
        } catch (caught) {
            // Saving into a new project still works without the list, so open the form and say what went wrong.
            setError(caught instanceof Error ? caught.message : "Could not load your projects.");
        } finally {
            setLoadingList(false);
            setOpen(true);
        }
    };

    const save = async () => {
        setBusy(true);
        setError(null);
        try {
            let target = projects?.find((project) => project.id === choice);
            if (!target) {
                if (!newName.trim()) {
                    setError("Give the project a name.");
                    return;
                }
                target = await createProject({
                    name: newName.trim(),
                    primary_goal: draft.context?.primaryGoal.trim() || undefined,
                    framework: draft.context?.framework.trim() || undefined,
                });
            }
            const result = await saveProjectFiles(target.id, filesOf(draft));
            setSaved({ id: target.id, name: target.name, rejected: result.rejected.length });
            setOpen(false);
            onSaved?.(target.id);
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not save to the project.");
        } finally {
            setBusy(false);
        }
    };

    if (saved) {
        return (
            <p role="status" className="flex items-center text-sm text-subtle">
                Saved to {saved.name}
                {saved.rejected > 0 ? ` (${saved.rejected} skipped)` : ""}.&nbsp;
                <Link to={`/projects/${saved.id}`} className="text-brand underline underline-offset-4">
                    Open project
                </Link>
            </p>
        );
    }

    if (!open) {
        return (
            <Button variant="outline" onClick={() => void show()} disabled={loadingList} aria-busy={loadingList}>
                {loadingList ? "Loading…" : "Save to project"}
            </Button>
        );
    }

    const creating = choice === NEW_PROJECT || !projects?.some((project) => project.id === choice);

    return (
        <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
                <label htmlFor="save-project-choice" className="text-sm font-medium text-muted-foreground">
                    Project
                </label>
                <select
                    id="save-project-choice"
                    value={choice}
                    onChange={(event) => setChoice(event.target.value)}
                    className="h-10 min-w-48 rounded-md border border-line bg-surface-raised px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                    {(projects ?? []).map((project) => (
                        <option key={project.id} value={project.id}>
                            {project.name}
                        </option>
                    ))}
                    <option value={NEW_PROJECT}>New project…</option>
                </select>
            </div>
            {creating && (
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="save-project-name" className="text-sm font-medium text-muted-foreground">
                        New project name
                    </label>
                    <input
                        id="save-project-name"
                        value={newName}
                        onChange={(event) => setNewName(event.target.value)}
                        className="h-10 rounded-md border border-line bg-surface-raised px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    />
                </div>
            )}
            <Button onClick={() => void save()} disabled={busy}>
                {busy ? "Saving…" : "Save"}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
                Cancel
            </Button>
            {error && (
                <p role="alert" className="basis-full text-sm text-destructive">
                    {error}
                </p>
            )}
        </div>
    );
}
