import { Link } from "react-router-dom";

import { useAuth } from "@/components/auth/auth-context";
import { ErrorNotice, LoadingNotice, PageFrame } from "@/components/history/page-frame";
import { DocumentForm } from "@/components/documents/document-form";
import { DocumentList } from "@/components/documents/document-list";
import { listDocuments } from "@/lib/api";
import { CHARS_USED_PER_ANALYSIS } from "@/lib/documents";
import { useLoad } from "@/lib/use-load";

const SUBTITLE =
    "Add your own coding standards or grading rubric. When you analyze code you can choose to have it judged against them.";

/** The Documentation tab: the signed-in user's own documents, which an analysis can be judged against. */
export function DocumentationPage() {
    const { status, configured } = useAuth();

    if (status === "loading") {
        return (
            <PageFrame data-testid="documentation-page" title="Documentation" subtitle={SUBTITLE}>
                <LoadingNotice />
            </PageFrame>
        );
    }

    if (status !== "signed-in") {
        return (
            <PageFrame data-testid="documentation-page" title="Documentation" subtitle={SUBTITLE}>
                <p data-testid="documentation-sign-in" className="text-sm text-subtle">
                    {configured ? (
                        <>
                            Your documents are kept in your account.{" "}
                            <Link to="/login" className="text-brand underline underline-offset-4">
                                Sign in
                            </Link>{" "}
                            to add them.
                        </>
                    ) : (
                        "Sign-in is not set up here, so documents cannot be saved."
                    )}
                </p>
            </PageFrame>
        );
    }

    return <SignedInDocumentation />;
}

function SignedInDocumentation() {
    const documents = useLoad((signal) => listDocuments(signal), []);
    const items = documents.data ?? [];

    return (
        <PageFrame data-testid="documentation-page" title="Documentation" subtitle={SUBTITLE}>
            <DocumentForm onAdded={documents.reload} />
            <p className="text-sm text-subtle">
                Only you can see your documents. Choose which to use on the New Analysis page; with none chosen, code is analyzed as
                usual. An analysis reads about {CHARS_USED_PER_ANALYSIS.toLocaleString()} characters across the documents you pick, so
                keep them focused.
            </p>
            {documents.error ? (
                <ErrorNotice message={documents.error} onRetry={documents.reload} />
            ) : documents.loading && !documents.data ? (
                <LoadingNotice />
            ) : items.length === 0 ? (
                <p className="text-sm text-subtle">No documents yet. Add your standards or rubric above.</p>
            ) : (
                <DocumentList documents={items} onChanged={documents.reload} />
            )}
        </PageFrame>
    );
}
