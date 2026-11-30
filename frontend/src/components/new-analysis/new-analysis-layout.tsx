import type { ReactNode } from "react";

export interface NewAnalysisLayoutProps {
    workspace: ReactNode;
    sidebar: ReactNode;
}

/**
 * Responsive two-column composition for the New Analysis page: a flexible
 * workspace column and a sidebar column that holds Project Context and
 * Ready/CTA (FE-04A, responsive behavior added in FE-04H).
 *
 * Below the `xl` breakpoint (Narrow/Medium tiers, FE-04H) the columns stack
 * with the workspace first so input stays first in DOM/read order, and the
 * sidebar becomes full width. At `xl` and above (Desktop tier) the columns
 * sit side by side with a stable-width sidebar. Not responsible for routing
 * or the surrounding AppShell; see FE-04A Scope Clarifications.
 */
export function NewAnalysisLayout({ workspace, sidebar }: NewAnalysisLayoutProps) {
    return (
        <div
            data-testid="new-analysis-layout"
            className="flex w-full flex-col items-stretch gap-6 overflow-x-hidden xl:flex-row xl:items-start"
        >
            <div data-testid="analysis-layout-workspace-column" className="min-w-0 flex-1">
                {workspace}
            </div>
            <div data-testid="analysis-layout-sidebar-column" className="w-[352px] max-xl:w-full shrink-0">
                {sidebar}
            </div>
        </div>
    );
}
