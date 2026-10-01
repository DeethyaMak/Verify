export function AnalysisPageHeader() {
    return (
        <header data-testid="analysis-page-header" className="flex flex-col gap-2">
            <h1 className="font-sans text-[30px] font-medium leading-tight text-foreground">
                New Analysis
            </h1>
            <p className="font-sans text-sm font-normal text-subtle">
                Provide code, add optional project context, and start an analysis from one screen.
            </p>
        </header>
    );
}
