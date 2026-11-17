import { Link } from "react-router-dom";

import { useAuth } from "@/components/auth/auth-context";
import { DocumentPicker } from "@/components/documents/document-picker";

export interface ReferenceCardProps {
    selected: string[];
    onChange: (ids: string[]) => void;
}

/** Sidebar card on the New Analysis page: judge this analysis against the user's own documents, or not. */
export function ReferenceCard({ selected, onChange }: ReferenceCardProps) {
    const { status, configured } = useAuth();
    if (status === "loading" || (status === "signed-out" && !configured)) {
        return null; // nothing to offer: documents need an account
    }

    return (
        <section data-testid="reference-card" className="rounded-2xl border border-line bg-surface-raised p-5">
            <div className="flex items-start justify-between gap-2">
                <h2 className="text-[17px] font-medium text-foreground">Your documents</h2>
                <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-subtle">Optional</span>
            </div>
            {status === "signed-in" && (
                <p className="mt-2 text-sm text-subtle">
                    Judge this code against your own standards or rubric.{" "}
                    <Link to="/documentation" className="text-brand underline underline-offset-4">
                        Manage documents
                    </Link>
                </p>
            )}
            <div className="mt-4">
                <DocumentPicker selected={selected} onChange={onChange} />
            </div>
        </section>
    );
}
