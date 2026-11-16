import { useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Bug, ListChecks, Plus, ShieldCheck, type LucideIcon } from "lucide-react";

import { useAuth } from "@/components/auth/auth-context";
import { DocumentForm } from "@/components/documents/document-form";
import { DocumentList } from "@/components/documents/document-list";
import { ErrorNotice, LoadingNotice } from "@/components/history/page-frame";
import { Button } from "@/components/ui/button";
import { listDocuments, type DocumentSummary } from "@/lib/api";
import { CHARS_USED_PER_ANALYSIS } from "@/lib/documents";
import { useLoad } from "@/lib/use-load";

// Styles for the tab buttons
const selectedTab = "rounded-xl border border-brand/60 bg-surface-raised px-4 py-2.5 text-sm font-medium text-brand-soft";
const otherTab = "rounded-xl border border-transparent px-4 py-2.5 text-sm text-foreground hover:bg-surface-raised";

interface BuiltInStandard {
    testId: string;
    icon: LucideIcon;
    title: string;
    kind: string;
    description: string;
    topics: string[];
    /** What Verify does with it, so the card never claims more than the analysis really uses. */
    applied: string;
}

/** The standards every analysis is labelled with. Mirrors backend/app/llm/standards.py. */
const BUILT_IN_STANDARDS: BuiltInStandard[] = [
    {
        testId: "owasp-card",
        icon: ShieldCheck,
        title: "OWASP Secure Coding Guidance",
        kind: "Security standard · Built-in",
        description:
            "A built-in security reference for identifying common vulnerabilities and explaining safer implementation patterns.",
        topics: ["Input validation", "Authentication", "Data protection"],
        applied: "Applied to every analysis: findings are labelled with their OWASP Top 10:2025 category, such as A05.",
    },
    {
        testId: "cwe-card",
        icon: Bug,
        title: "CWE Common Weakness Enumeration",
        kind: "Weakness catalog · Built-in",
        description:
            "A community catalog of software weakness types, used to name exactly what is wrong in a finding so it can be looked up.",
        topics: ["Injection", "Memory safety", "Hard-coded credentials"],
        applied: "Applied to every analysis: findings are labelled with a CWE identifier, such as CWE-89.",
    },
    {
        testId: "cert-card",
        icon: ListChecks,
        title: "SEI CERT Secure Coding",
        kind: "Coding standard · Built-in",
        description:
            "Rules from the SEI CERT coding standards that prevent undefined behaviour and security flaws in the code itself.",
        topics: ["Memory management", "Error handling", "Resource release"],
        applied:
            "Applied to Java and C++ analyses, with the matching rule cited, such as MEM51-CPP. CERT has no standard for Python, JavaScript, TypeScript or SQL.",
    },
];

/** The signed-in user's own documents, as the page needs them. Absent for guests, who cannot keep any. */
interface MyDocuments {
    documents: DocumentSummary[] | null;
    loading: boolean;
    error: string | null;
    reload: () => void;
}

/**
 * Documentation page: the standards and reference material Verify can use when reviewing code.
 * Documents belong to an account, so they are loaded only for a signed-in user; everyone else sees the page
 * as it was before uploading existed.
 */
export function DocumentationPage() {
    const { status } = useAuth();
    return status === "signed-in" ? <SignedInDocumentationPage /> : <DocumentationLayout />;
}

function SignedInDocumentationPage() {
    const documents = useLoad((signal) => listDocuments(signal), []);
    return (
        <DocumentationLayout
            mine={{ documents: documents.data, loading: documents.loading, error: documents.error, reload: documents.reload }}
        />
    );
}

function DocumentationLayout({ mine }: { mine?: MyDocuments }) {
    const { configured } = useAuth();
    // Which tab is open: "builtin" or "mine"
    const [tab, setTab] = useState("builtin");

    const emptySentence = mine
        ? "Use the form above to add your first document."
        : configured
          ? "Sign in to add yours."
          : "Uploading documents is coming soon.";

    const emptyLibrary = (asPanel: boolean) => (
        <section
            role={asPanel ? "tabpanel" : undefined}
            data-testid="documentation-empty"
            className="flex flex-col items-center gap-4 rounded-2xl border border-line bg-surface-raised px-6 py-12 text-center"
        >
            <span className="flex size-12 items-center justify-center rounded-xl bg-surface">
                <BookOpen aria-hidden="true" className="size-5 text-subtle" />
            </span>
            <h2 className="text-xl text-foreground">Your reference library starts here</h2>
            <p className="max-w-lg text-sm text-subtle">
                Add company guidelines, course requirements, or notes to give Verify more context for your
                code. {emptySentence}
            </p>
            <p className="text-xs text-subtle">Built-in standards remain available in the other tab.</p>
        </section>
    );

    return (
        <div data-testid="documentation-page" className="flex flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
                {/* Page header */}
                <header className="flex flex-wrap items-end justify-between gap-4">
                    <div className="flex flex-col gap-2">
                        <p className="text-xs font-medium uppercase tracking-[0.2em] text-brand-soft">
                            Analysis references
                        </p>
                        <h1 className="text-[30px] leading-tight text-foreground">Documentation</h1>
                        <p className="text-sm text-subtle">
                            Manage the standards, guidelines, and reference material Verify can use when evaluating
                            your code.
                        </p>
                    </div>
                    <div className="flex flex-col items-start gap-1 sm:items-end">
                        <Button disabled={!mine} onClick={() => setTab("mine")}>
                            <Plus aria-hidden="true" />
                            Add documentation
                        </Button>
                        {!mine && (
                            <span className="text-xs text-subtle">
                                {configured ? "Sign in to add your own documentation." : "Uploading is coming soon."}
                            </span>
                        )}
                    </div>
                </header>

                {/* Tabs */}
                <div role="tablist" aria-label="Documentation sources" className="flex gap-2">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === "builtin"}
                        onClick={() => setTab("builtin")}
                        className={tab === "builtin" ? selectedTab : otherTab}
                    >
                        Built-in Standards <span className="ml-2 text-xs text-subtle">{BUILT_IN_STANDARDS.length}</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === "mine"}
                        onClick={() => setTab("mine")}
                        className={tab === "mine" ? selectedTab : otherTab}
                    >
                        My Documentation <span className="ml-2 text-xs text-subtle">{mine?.documents?.length ?? 0}</span>
                    </button>
                </div>

                {/* Built-in Standards tab: OWASP, CWE and CERT cards */}
                {tab === "builtin" && (
                    <div role="tabpanel" className="flex flex-col gap-6">
                        {BUILT_IN_STANDARDS.map((standard) => (
                            <BuiltInStandardCard key={standard.testId} standard={standard} />
                        ))}
                    </div>
                )}

                {/* My Documentation tab: the signed-in user's own documents; an empty state for everyone else */}
                {tab === "mine" && !mine && emptyLibrary(true)}
                {tab === "mine" && mine && (
                    <div role="tabpanel" data-testid="my-documents" className="flex flex-col gap-6">
                        <DocumentForm onAdded={mine.reload} />
                        <p className="text-sm text-subtle">
                            Only you can see your documents. Choose which to use on the{" "}
                            <Link to="/new-analysis" className="text-brand underline underline-offset-4">
                                New Analysis
                            </Link>{" "}
                            page; with none chosen, code is analyzed as usual. An analysis reads about{" "}
                            {CHARS_USED_PER_ANALYSIS.toLocaleString()} characters across the documents you pick, so keep
                            them focused.
                        </p>
                        {mine.error ? (
                            <ErrorNotice message={mine.error} onRetry={mine.reload} />
                        ) : !mine.documents ? (
                            <LoadingNotice />
                        ) : mine.documents.length === 0 ? (
                            emptyLibrary(false)
                        ) : (
                            <DocumentList documents={mine.documents} onChanged={mine.reload} />
                        )}
                    </div>
                )}

                {/* Info box at the bottom */}
                <aside className="flex items-start gap-4 rounded-2xl border border-line bg-surface-raised p-5">
                    <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-foreground" />
                    <div className="flex flex-col gap-1">
                        <h2 className="text-sm font-medium text-foreground">References, not another checklist</h2>
                        <p className="text-sm text-subtle">
                            Verify may use available documentation as supporting evidence during an analysis.
                            Recommendations remain tied to your code and the relevant source.
                        </p>
                    </div>
                </aside>
            </div>
        </div>
    );
}

function BuiltInStandardCard({ standard }: { standard: BuiltInStandard }) {
    const Icon = standard.icon;
    return (
        <section
            data-testid={standard.testId}
            className="flex flex-col gap-5 rounded-2xl border border-line bg-surface-raised p-6"
        >
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                    <span className="flex size-12 items-center justify-center rounded-xl bg-surface">
                        <Icon aria-hidden="true" className="size-5 text-foreground" />
                    </span>
                    <div className="flex flex-col gap-1">
                        <h2 className="text-lg font-medium text-foreground">{standard.title}</h2>
                        <p className="text-sm text-subtle">{standard.kind}</p>
                    </div>
                </div>
                <span className="rounded-lg bg-surface px-3 py-1 text-xs text-success">● Available</span>
            </div>

            <p className="text-sm text-foreground">{standard.description}</p>

            <ul className="flex flex-wrap gap-3">
                {standard.topics.map((topic) => (
                    <li key={topic} className="rounded-lg bg-surface px-3 py-2 text-xs text-foreground">
                        {topic}
                    </li>
                ))}
            </ul>

            <p className="text-sm text-foreground">{standard.applied}</p>

            <p className="text-xs text-subtle">Maintained by Verify · Read-only reference</p>
        </section>
    );
}

