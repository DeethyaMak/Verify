import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { createTextDocument, uploadDocument, type DocumentKind } from "@/lib/api";
import { DOCUMENT_EXTENSIONS, KIND_OPTIONS, validateDocumentFile } from "@/lib/documents";

const FIELD =
    "h-10 w-full rounded-md border border-line bg-surface-raised px-3 text-sm text-foreground outline-none placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-brand";

type Mode = "upload" | "paste";

export interface DocumentFormProps {
    /** Called after a document is saved, so the list can refresh. */
    onAdded: () => void;
}

/** Adds a document: an uploaded file (Markdown, text, PDF, Word) or pasted text. */
export function DocumentForm({ onAdded }: DocumentFormProps) {
    const [mode, setMode] = useState<Mode>("upload");
    const [file, setFile] = useState<File | null>(null);
    const [name, setName] = useState("");
    const [kind, setKind] = useState<DocumentKind>("standards");
    const [text, setText] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const fileInput = useRef<HTMLInputElement>(null);

    const reset = () => {
        setFile(null);
        setName("");
        setText("");
        if (fileInput.current) fileInput.current.value = "";
    };

    const choose = (chosen: File | null) => {
        setError(chosen ? validateDocumentFile(chosen) : null);
        setFile(chosen);
    };

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setError(null);
        if (mode === "upload") {
            if (!file) return setError("Choose a file to add.");
            const problem = validateDocumentFile(file);
            if (problem) return setError(problem);
        } else {
            if (!name.trim()) return setError("Give the document a name.");
            if (!text.trim()) return setError("Paste the text of the document.");
        }

        setBusy(true);
        try {
            if (mode === "upload" && file) {
                await uploadDocument(file, { name, kind });
            } else {
                await createTextDocument({ name: name.trim(), kind, text });
            }
            reset();
            onAdded();
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not add the document.");
        } finally {
            setBusy(false);
        }
    };

    const tab = (value: Mode, label: string) => (
        <button
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => {
                setMode(value);
                setError(null);
            }}
            className={`rounded-md px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                mode === value ? "bg-surface-strong text-foreground" : "text-subtle hover:text-foreground"
            }`}
        >
            {label}
        </button>
    );

    return (
        <form
            onSubmit={submit}
            data-testid="document-form"
            className="flex flex-col gap-4 rounded-2xl border border-line bg-surface-raised p-6"
        >
            <h2 className="text-base font-medium text-foreground">Add a document</h2>
            <div role="tablist" aria-label="How to add the document" className="flex gap-1">
                {tab("upload", "Upload a file")}
                {tab("paste", "Paste text")}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
                {mode === "upload" && (
                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                        <label htmlFor="document-file" className="text-sm font-medium text-muted-foreground">
                            File
                        </label>
                        <input
                            id="document-file"
                            ref={fileInput}
                            type="file"
                            accept={DOCUMENT_EXTENSIONS.join(",")}
                            onChange={(event) => choose(event.target.files?.[0] ?? null)}
                            className="text-sm text-foreground file:mr-3 file:rounded-md file:border file:border-line file:bg-surface-raised file:px-3 file:py-2 file:text-sm file:text-foreground"
                        />
                        <p className="text-xs text-subtle">Markdown, text, PDF or Word (.docx), up to 5 MB. Scanned PDFs have no text to read.</p>
                    </div>
                )}
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="document-name" className="text-sm font-medium text-muted-foreground">
                        Name{mode === "upload" ? " (optional)" : ""}
                    </label>
                    <input
                        id="document-name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        maxLength={120}
                        placeholder={mode === "upload" ? "Defaults to the file name" : "e.g., Team coding standards"}
                        className={FIELD}
                    />
                </div>
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="document-kind" className="text-sm font-medium text-muted-foreground">
                        What is it?
                    </label>
                    <select id="document-kind" value={kind} onChange={(event) => setKind(event.target.value as DocumentKind)} className={FIELD}>
                        {KIND_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </div>
                {mode === "paste" && (
                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                        <label htmlFor="document-text" className="text-sm font-medium text-muted-foreground">
                            Text
                        </label>
                        <textarea
                            id="document-text"
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                            rows={8}
                            placeholder="Paste your standards or rubric here"
                            className="w-full rounded-md border border-line bg-surface-raised px-3 py-2 text-sm text-foreground outline-none placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-brand"
                        />
                    </div>
                )}
            </div>

            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
            <div>
                <Button type="submit" disabled={busy}>
                    {busy ? "Adding…" : "Add document"}
                </Button>
            </div>
        </form>
    );
}
