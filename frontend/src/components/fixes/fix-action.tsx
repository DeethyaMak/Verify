import { useState } from "react";
import { Link } from "react-router-dom";

import { FixDiffs } from "@/components/fixes/fix-diffs";
import { Button } from "@/components/ui/button";
import { applyFix, previewFix, suggestFix, type FixEdit, type FixPreview, type ReviewIssue } from "@/lib/api";

/** The project whose saved files a fix would change, and the saved analysis the issues came from, if any. */
export interface FixContext {
    projectId: string;
    /** Set when the issues belong to a saved analysis of this project; fixes then match the text it ran on. */
    analysisId?: string;
    /** Maps the path an issue is shown under to the path of the saved file (a pasted snippet is saved as a file). */
    pathOf?: (reviewedPath: string) => string;
}

type Step =
    | { name: "idle" }
    | { name: "finding" }
    | { name: "none"; reason: string }
    | { name: "ready"; edit: FixEdit; preview: FixPreview; explanation: string | null; byModel: boolean }
    | { name: "applying"; edit: FixEdit; preview: FixPreview; explanation: string | null; byModel: boolean }
    | { name: "applied" }
    | { name: "failed"; message: string };

export interface FixActionProps {
    context: FixContext;
    path: string;
    issue: ReviewIssue;
}

/**
 * Offers to fix one issue in the project's saved file. The change is always shown as a diff first, and only
 * applied when the user says so; it is saved as a new version, so restoring the version before it undoes it.
 */
export function FixAction({ context, path, issue }: FixActionProps) {
    const [step, setStep] = useState<Step>({ name: "idle" });
    const failed = (caught: unknown) =>
        setStep({ name: "failed", message: caught instanceof Error ? caught.message : "Something went wrong." });

    const find = async () => {
        setStep({ name: "finding" });
        try {
            const suggestion = await suggestFix(context.projectId, {
                analysis_id: context.analysisId,
                path: context.pathOf ? context.pathOf(path) : path,
                line: issue.line,
                category: issue.category,
                message: issue.message,
                severity: issue.severity,
                suggestion: issue.suggestion,
            });
            if (!suggestion.available || !suggestion.edit) {
                setStep({ name: "none", reason: suggestion.reason ?? "There is no automatic fix for this issue yet." });
                return;
            }
            const preview = await previewFix(context.projectId, [suggestion.edit]);
            setStep({
                name: "ready",
                edit: suggestion.edit,
                preview,
                explanation: suggestion.explanation,
                byModel: suggestion.origin === "llm",
            });
        } catch (caught) {
            failed(caught);
        }
    };

    const apply = async () => {
        if (step.name !== "ready") return;
        const { edit, preview, explanation, byModel } = step;
        setStep({ name: "applying", edit, preview, explanation, byModel });
        try {
            await applyFix(context.projectId, {
                edits: [edit],
                expected_head: preview.head_id,
                message: `Fix ${issue.category} issue at ${path}:${issue.line}`,
                analysis_id: context.analysisId,
            });
            setStep({ name: "applied" });
        } catch (caught) {
            failed(caught);
        }
    };

    const label = `${issue.category} issue on line ${issue.line} of ${path}`;

    switch (step.name) {
        case "idle":
            return (
                <div className="mt-2">
                    <Button variant="outline" size="sm" aria-label={`Suggest a fix for the ${label}`} onClick={() => void find()}>
                        Suggest fix
                    </Button>
                </div>
            );
        case "finding":
            return (
                <p role="status" className="mt-2 text-sm text-subtle">
                    Looking for a fix…
                </p>
            );
        case "none":
            return (
                <p role="status" className="mt-2 text-sm text-subtle">
                    {step.reason}
                </p>
            );
        case "applied":
            return (
                <p role="status" className="mt-2 text-sm text-success">
                    Fix applied and saved as a new version.{" "}
                    <Link to={`/projects/${context.projectId}`} className="underline underline-offset-4">
                        View versions
                    </Link>
                </p>
            );
        case "failed":
            return (
                <div role="alert" className="mt-2 flex flex-wrap items-center gap-3 text-sm text-destructive">
                    <span>{step.message}</span>
                    <button type="button" onClick={() => setStep({ name: "idle" })} className="underline underline-offset-4">
                        Try again
                    </button>
                </div>
            );
        case "ready":
        case "applying": {
            const busy = step.name === "applying";
            return (
                <div data-testid="fix-preview" className="mt-3 flex flex-col gap-2">
                    {step.byModel && (
                        <p className="text-sm text-warning">
                            Written by the model, which can be wrong. Read the change before you apply it.
                        </p>
                    )}
                    {step.explanation && <p className="text-sm text-muted-foreground">{step.explanation}</p>}
                    <FixDiffs preview={step.preview} />
                    <div className="flex gap-3">
                        <Button size="sm" disabled={busy} onClick={() => void apply()}>
                            {busy ? "Applying…" : "Apply fix"}
                        </Button>
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setStep({ name: "idle" })}>
                            Cancel
                        </Button>
                    </div>
                </div>
            );
        }
    }
}
