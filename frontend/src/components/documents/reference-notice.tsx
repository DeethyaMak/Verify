import type { ReferenceUsed } from "@/lib/api";

/** Says which of the user's documents a result was judged against, and when a long one was cut short. */
export function ReferenceNotice({ reference }: { reference?: ReferenceUsed | null }) {
    if (!reference || reference.documents.length === 0) return null;

    const trimmed = reference.documents.filter((document) => document.chars_used < document.chars_total);
    return (
        <section
            data-testid="reference-notice"
            className="flex flex-col gap-1 rounded-lg border border-line bg-surface-raised px-4 py-3 text-sm"
        >
            <p className="text-foreground">
                <span className="font-medium">Judged against your documents:</span>{" "}
                {reference.documents.map((document) => document.name).join(", ")}
            </p>
            {trimmed.length > 0 && (
                <p className="text-xs text-warning">
                    Only the start of {trimmed.map((document) => document.name).join(", ")} fit, so rules later in{" "}
                    {trimmed.length === 1 ? "it were" : "them were"} not checked.
                </p>
            )}
        </section>
    );
}
