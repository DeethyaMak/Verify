import { useState } from "react";
import { Link } from "react-router-dom";

import { FixDiffs } from "@/components/fixes/fix-diffs";
import type { FixContext } from "@/components/fixes/fix-action";
import { Button } from "@/components/ui/button";
import { applyFix, previewFix, suggestAllFixes, type FixEdit, type FixIssueRef, type FixPreview } from "@/lib/api";

type Step =
    | { name: "idle" }
    | { name: "finding" }
    | { name: "none" }
    | { name: "ready"; edits: FixEdit[]; preview: FixPreview }
    | { name: "applying"; edits: FixEdit[]; preview: FixPreview }
    | { name: "applied"; count: number }
    | { name: "failed"; message: string };

const files = (count: number) => `${count} ${count === 1 ? "file" : "files"}`;
const fixes = (count: number) => `${count} ${count === 1 ? "fix" : "fixes"}`;

/**
 * Applies every fix the checks can make without the model, in one step and one new version. Fixes the model
 * would have to write are left to the per-issue buttons, since each of those costs a model call.
 */
export function FixAll({ context, issues = [] }: { context: FixContext; issues?: FixIssueRef[] }) {
    const [step, setStep] = useState<Step>({ name: "idle" });
    const failed = (caught: unknown) =>
        setStep({ name: "failed", message: caught instanceof Error ? caught.message : "Something went wrong." });

    const find = async () => {
        setStep({ name: "finding" });
        try {
            // A saved analysis of the project supplies its own findings; otherwise the page's are sent.
            const { edits } = await suggestAllFixes(
                context.projectId,
                context.analysisId ? { analysis_id: context.analysisId } : { issues }
            );
            if (edits.length === 0) {
                setStep({ name: "none" });
                return;
            }
            setStep({ name: "ready", edits, preview: await previewFix(context.projectId, edits) });
        } catch (caught) {
            failed(caught);
        }
    };

    const apply = async () => {
        if (step.name !== "ready") return;
        const { edits, preview } = step;
        setStep({ name: "applying", edits, preview });
        try {
            await applyFix(context.projectId, {
                edits,
                expected_head: preview.head_id,
                message: `Applied ${fixes(edits.length)}`,
                analysis_id: context.analysisId,
            });
            setStep({ name: "applied", count: edits.length });
        } catch (caught) {
            failed(caught);
        }
    };

    return (
        <section aria-labelledby="fix-all-heading" data-testid="fix-all" className="flex flex-col gap-2 rounded-lg border border-line bg-surface-raised p-4">
            <h2 id="fix-all-heading" className="text-base font-medium text-foreground">
                Automatic fixes
            </h2>
            {step.name === "idle" && (
                <>
                    <p className="text-sm text-subtle">
                        Some findings have an exact fix that needs no guesswork. Apply them all at once; you see every change first.
                    </p>
                    <div>
                        <Button variant="outline" size="sm" onClick={() => void find()}>
                            Apply all automatic fixes
                        </Button>
                    </div>
                </>
            )}
            {step.name === "finding" && (
                <p role="status" className="text-sm text-subtle">
                    Looking for fixes…
                </p>
            )}
            {step.name === "none" && (
                <p role="status" className="text-sm text-subtle">
                    None of this analysis&apos;s findings has an automatic fix. Use Suggest fix on an issue to ask the model for one.
                </p>
            )}
            {step.name === "applied" && (
                <p role="status" className="text-sm text-success">
                    Applied {fixes(step.count)} as one new version.{" "}
                    <Link to={`/projects/${context.projectId}`} className="underline underline-offset-4">
                        View versions
                    </Link>
                </p>
            )}
            {step.name === "failed" && (
                <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
                    <span>{step.message}</span>
                    <button type="button" onClick={() => setStep({ name: "idle" })} className="underline underline-offset-4">
                        Try again
                    </button>
                </div>
            )}
            {(step.name === "ready" || step.name === "applying") && (
                <div data-testid="fix-all-preview" className="flex flex-col gap-3">
                    <p className="text-sm text-muted-foreground">
                        {fixes(step.edits.length)} in {files(step.preview.files.length)}:
                    </p>
                    <FixDiffs preview={step.preview} />
                    <div className="flex gap-3">
                        <Button size="sm" disabled={step.name === "applying"} onClick={() => void apply()}>
                            {step.name === "applying" ? "Applying…" : `Apply ${fixes(step.edits.length)}`}
                        </Button>
                        <Button size="sm" variant="ghost" disabled={step.name === "applying"} onClick={() => setStep({ name: "idle" })}>
                            Cancel
                        </Button>
                    </div>
                </div>
            )}
        </section>
    );
}
