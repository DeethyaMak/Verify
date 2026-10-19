export interface PlaceholderPageProps {
    /** Page title, e.g. a navigation destination's label. */
    title: string;
}

/**
 * Minimal reusable placeholder for navigation destinations that do not yet
 * have a real implementation (FE-NAV-01). Intentionally not a final page —
 * Projects, History, Documentation, Settings, and Profile get real pages
 * in later tickets.
 */
export function PlaceholderPage({ title }: PlaceholderPageProps) {
    return (
        <div data-testid="placeholder-page" className="flex h-full flex-col items-center justify-center gap-2 p-8">
            <h1 className="font-sans text-xl font-medium text-foreground">{title}</h1>
            <p className="text-sm text-subtle">Coming soon.</p>
        </div>
    );
}
