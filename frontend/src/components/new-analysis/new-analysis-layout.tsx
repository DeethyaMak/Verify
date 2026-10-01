import type { ReactNode } from "react";

export interface NewAnalysisLayoutProps {
    workspace: ReactNode;
    sidebar: ReactNode;
}

/**
 * Desktop two-column composition for the New Analysis page: a flexible
 * workspace column on the left and a stable-width sidebar column on the
 * right (FE-04A). Not responsible for routing or the surrounding AppShell;
 * see FE-04A Scope Clarifications.
 */
export function NewAnalysisLayout({ workspace, sidebar }: NewAnalysisLayoutProps) {
    return (
        <div
            data-testid="new-analysis-layout"
            className="mx-auto flex w-full max-w-[1200px] items-start gap-6 overflow-x-hidden"
        >
            <div data-testid="analysis-layout-workspace-column" className="min-w-0 flex-1">
                {workspace}
            </div>
            <div data-testid="analysis-layout-sidebar-column" className="w-[352px] shrink-0">
                {sidebar}
            </div>
        </div>
    );
}
