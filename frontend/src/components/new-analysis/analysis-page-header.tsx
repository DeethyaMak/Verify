export function AnalysisPageHeader() {
    return (
        <header data-testid="analysis-page-header" className="flex flex-col gap-1">
            <h1 className="text-2xl font-medium text-foreground">New Analysis</h1>
            <p className="text-sm text-subtle">
                Provide code, add optional project context, and start an analysis from one screen.
            </p>
        </header>
    );
}
