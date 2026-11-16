import { useState } from "react";

import { Button } from "@/components/ui/button";
import { deleteDocument, getDocument, type DocumentDetail, type DocumentSummary } from "@/lib/api";
import { CHARS_USED_PER_ANALYSIS, kindLabel } from "@/lib/documents";
import { formatTimestamp } from "@/lib/formatting";

export interface DocumentListProps {
    documents: DocumentSummary[];
    /** Called after a document is deleted, so the list can refresh. */
    onChanged: () => void;
}

/** The user's documents, each with a way to read the text Verify extracted and to delete it. */
export function DocumentList({ documents, onChanged }: DocumentListProps) {
    return (
        <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-surface-raised">
            {documents.map((document) => (
                <DocumentRow key={document.id} document={document} onChanged={onChanged} />
            ))}
        </ul>
    );
}

function DocumentRow({ document, onChanged }: { document: DocumentSummary; onChanged: () => void }) {
    const [detail, setDetail] = useState<DocumentDetail | null>(null);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const toggle = async () => {
        if (open) return setOpen(false);
        setOpen(true);
        if (detail) return;
        setLoading(true);
        setError(null);
        try {
            setDetail(await getDocument(document.id));
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not load the document.");
        } finally {
            setLoading(false);
        }
    };

    const remove = async () => {
        setError(null);
        try {
            await deleteDocument(document.id);
            onChanged();
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not delete the document.");
            setConfirming(false);
        }
    };

    const details = [document.filename, `${document.char_count.toLocaleString()} characters`, `added ${formatTimestamp(document.created_at)}`]
        .filter(Boolean)
        .join(" · ");

    return (
        <li data-testid="document-row" className="flex flex-col gap-2 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2">
                        <span className="break-words text-sm font-medium text-foreground">{document.name}</span>
                        <span className="rounded-full border border-line px-2 py-0.5 text-xs text-subtle">{kindLabel(document.kind)}</span>
                    </span>
                    <span className="text-xs text-subtle">{details}</span>
                </div>
                {confirming ? (
                    <div className="flex items-center gap-2">
                        <span className="text-sm text-foreground">Delete this document?</span>
                        <Button size="sm" variant="destructive" onClick={() => void remove()}>
                            Delete
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                            Cancel
                        </Button>
                    </div>
                ) : (
                    <div className="flex items-center gap-2">
                        <Button size="sm" variant="outline" aria-expanded={open} onClick={() => void toggle()}>
                            {open ? "Hide text" : "View text"}
                        </Button>
                        <Button size="sm" variant="ghost" aria-label={`Delete ${document.name}`} onClick={() => setConfirming(true)}>
                            Delete
                        </Button>
                    </div>
                )}
            </div>

            {document.char_count > CHARS_USED_PER_ANALYSIS && (
                <p className="text-xs text-warning">
                    Longer than the {CHARS_USED_PER_ANALYSIS.toLocaleString()} characters an analysis reads, so only the start is used.
                    Split it into focused documents to use all of it.
                </p>
            )}
            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
            {open && (
                <div>
                    {loading ? (
                        <p role="status" className="text-sm text-subtle">
                            Loading…
                        </p>
                    ) : (
                        detail && (
                            <>
                                <p className="mb-1 text-xs text-subtle">This is the text Verify reads.</p>
                                <pre
                                    data-testid="document-text"
                                    className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md border border-line bg-surface-strong p-3 text-xs text-foreground"
                                >
                                    {detail.content}
                                </pre>
                            </>
                        )
                    )}
                </div>
            )}
        </li>
    );
}
