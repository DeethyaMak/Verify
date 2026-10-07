/**
 * Static privacy indicator shown alongside the New Analysis page heading
 * (FE-04C): "● Private by default", styled as a rounded pill with a
 * success-tinted background and border (docs/issues/Code Snippet.png).
 */
export function PrivacyBadge() {
    return (
        <div
            data-testid="privacy-badge"
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1 text-xs font-medium text-success"
        >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
            Private by default
        </div>
    );
}
