import { DiffView } from "@/components/projects/diff-view";
import type { FixPreview } from "@/lib/api";

/** The changes a preview describes, one diff per file, with the totals. */
export function FixDiffs({ preview }: { preview: FixPreview }) {
    return (
        <div className="flex flex-col gap-2">
            {preview.files.map((file) => (
                <div key={file.path} className="flex flex-col gap-1">
                    {preview.files.length > 1 && <p className="font-mono text-xs text-foreground">{file.path}</p>}
                    <DiffView diff={file.diff} label={`Proposed change to ${file.path}`} />
                </div>
            ))}
            <p className="text-xs text-subtle">
                <span className="text-success">+{preview.added}</span> <span className="text-destructive">−{preview.removed}</span>{" "}
                · saved as a new version, so you can restore the one before it.
            </p>
        </div>
    );
}
