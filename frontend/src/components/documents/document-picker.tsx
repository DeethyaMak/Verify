import { useEffect } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "@/components/auth/auth-context";
import { listDocuments } from "@/lib/api";
import { kindLabel, MAX_DOCUMENTS_PER_ANALYSIS } from "@/lib/documents";
import { useLoad } from "@/lib/use-load";

export interface DocumentPickerProps {
    selected: string[];
    onChange: (ids: string[]) => void;
}

/**
 * Lets a signed-in user choose which of their documents an analysis is judged against. Nothing chosen means the
 * normal analysis. Guests see a hint to sign in, since documents belong to an account.
 */
export function DocumentPicker({ selected, onChange }: DocumentPickerProps) {
    const { status, configured } = useAuth();

    if (status === "signed-in") {
        return <SignedInPicker selected={selected} onChange={onChange} />;
    }
    if (status === "signed-out" && configured) {
        return (
            <p data-testid="document-picker-sign-in" className="text-sm text-subtle">
                <Link to="/login" className="text-brand underline underline-offset-4">
                    Sign in
                </Link>{" "}
                to judge your code against your own standards or rubric.
            </p>
        );
    }
    return null;
}

function SignedInPicker({ selected, onChange }: DocumentPickerProps) {
    const documents = useLoad((signal) => listDocuments(signal), []);
    const items = documents.data;

    // A document deleted elsewhere can no longer be chosen.
    useEffect(() => {
        if (!items) return;
        const known = new Set(items.map((document) => document.id));
        if (selected.some((id) => !known.has(id))) {
            onChange(selected.filter((id) => known.has(id)));
        }
    }, [items, selected, onChange]);

    if (documents.error) {
        return (
            <p role="alert" className="text-sm text-destructive">
                Could not load your documents. <button type="button" className="underline underline-offset-4" onClick={documents.reload}>Try again</button>
            </p>
        );
    }
    if (!items) {
        return (
            <p role="status" className="text-sm text-subtle">
                Loading your documents…
            </p>
        );
    }
    if (items.length === 0) {
        return (
            <p data-testid="document-picker-empty" className="text-sm text-subtle">
                You have not added any documents.{" "}
                <Link to="/documentation" className="text-brand underline underline-offset-4">
                    Add your standards or rubric
                </Link>{" "}
                to judge code against them.
            </p>
        );
    }

    const atLimit = selected.length >= MAX_DOCUMENTS_PER_ANALYSIS;
    const toggle = (id: string) =>
        onChange(selected.includes(id) ? selected.filter((current) => current !== id) : [...selected, id]);

    return (
        <div data-testid="document-picker" className="flex flex-col gap-3">
            <ul className="flex flex-col gap-2">
                {items.map((document) => {
                    const checked = selected.includes(document.id);
                    return (
                        <li key={document.id}>
                            <label className="flex cursor-pointer items-start gap-3 text-sm text-foreground">
                                <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={!checked && atLimit}
                                    onChange={() => toggle(document.id)}
                                    className="mt-0.5 size-4 accent-brand"
                                />
                                <span className="flex min-w-0 flex-col">
                                    <span className="break-words">{document.name}</span>
                                    <span className="text-xs text-subtle">{kindLabel(document.kind)}</span>
                                </span>
                            </label>
                        </li>
                    );
                })}
            </ul>
            <p role="status" className="text-xs text-subtle">
                {selected.length === 0
                    ? "None chosen: your code is analyzed as usual."
                    : `Your code will also be judged against ${selected.length === 1 ? "this document" : `these ${selected.length} documents`}.`}
                {atLimit && ` You can choose up to ${MAX_DOCUMENTS_PER_ANALYSIS}.`}
            </p>
        </div>
    );
}
