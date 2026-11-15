import { useState } from "react";
import { BookOpen, Plus, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";

// Styles for the tab buttons
const selectedTab = "rounded-xl border border-brand/60 bg-surface-raised px-4 py-2.5 text-sm font-medium text-brand-soft";
const otherTab = "rounded-xl border border-transparent px-4 py-2.5 text-sm text-foreground hover:bg-surface-raised";

/** Documentation page: the standards and reference material Verify can use when reviewing code. */
export function DocumentationPage() {
    // Which tab is open: "builtin" or "mine"
    const [tab, setTab] = useState("builtin");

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
                        <Button disabled>
                            <Plus aria-hidden="true" />
                            Add documentation
                        </Button>
                        <span className="text-xs text-subtle">Uploading is coming soon.</span>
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
                        Built-in Standards <span className="ml-2 text-xs text-subtle">1</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === "mine"}
                        onClick={() => setTab("mine")}
                        className={tab === "mine" ? selectedTab : otherTab}
                    >
                        My Documentation <span className="ml-2 text-xs text-subtle">0</span>
                    </button>
                </div>

                {/* Built-in Standards tab: the OWASP card */}
                {tab === "builtin" && (
                    <section
                        role="tabpanel"
                        data-testid="owasp-card"
                        className="flex flex-col gap-5 rounded-2xl border border-line bg-surface-raised p-6"
                    >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="flex items-start gap-4">
                                <span className="flex size-12 items-center justify-center rounded-xl bg-surface">
                                    <ShieldCheck aria-hidden="true" className="size-5 text-foreground" />
                                </span>
                                <div className="flex flex-col gap-1">
                                    <h2 className="text-lg font-medium text-foreground">OWASP Secure Coding Guidance</h2>
                                    <p className="text-sm text-subtle">Security standard · Built-in</p>
                                </div>
                            </div>
                            <span className="rounded-lg bg-surface px-3 py-1 text-xs text-success">● Available</span>
                        </div>

                        <p className="text-sm text-foreground">
                            A built-in security reference for identifying common vulnerabilities and explaining safer
                            implementation patterns.
                        </p>

                        <ul className="flex flex-wrap gap-3">
                            <li className="rounded-lg bg-surface px-3 py-2 text-xs text-foreground">Input validation</li>
                            <li className="rounded-lg bg-surface px-3 py-2 text-xs text-foreground">Authentication</li>
                            <li className="rounded-lg bg-surface px-3 py-2 text-xs text-foreground">Data protection</li>
                        </ul>

                        <p className="text-xs text-subtle">Maintained by Verify · Read-only reference</p>
                    </section>
                )}

                {/* My Documentation tab: empty until uploading is built */}
                {tab === "mine" && (
                    <section
                        role="tabpanel"
                        data-testid="documentation-empty"
                        className="flex flex-col items-center gap-4 rounded-2xl border border-line bg-surface-raised px-6 py-12 text-center"
                    >
                        <span className="flex size-12 items-center justify-center rounded-xl bg-surface">
                            <BookOpen aria-hidden="true" className="size-5 text-subtle" />
                        </span>
                        <h2 className="text-xl text-foreground">Your reference library starts here</h2>
                        <p className="max-w-lg text-sm text-subtle">
                            Add company guidelines, course requirements, or notes to give Verify more context for your
                            code. Uploading documents is coming soon.
                        </p>
                        <p className="text-xs text-subtle">Built-in standards remain available in the other tab.</p>
                    </section>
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