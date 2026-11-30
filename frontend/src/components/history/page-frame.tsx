import type { ReactNode } from "react";

export interface PageFrameProps {
    title: string;
    subtitle?: string;
    /** Buttons or links shown at the right of the title. */
    actions?: ReactNode;
    children: ReactNode;
    "data-testid"?: string;
}

/** Page frame for the Projects and History pages, matching the New Analysis page's spacing and title. */
export function PageFrame({ title, subtitle, actions, children, "data-testid": testId }: PageFrameProps) {
    return (
        <div data-testid={testId} className="flex flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
                <header className="flex flex-wrap items-end justify-between gap-4">
                    <div className="flex min-w-0 flex-col gap-2">
                        <h1 className="break-words font-sans text-[30px] font-normal leading-tight text-foreground">
                            {title}
                        </h1>
                        {subtitle && <p className="font-sans text-sm font-normal text-subtle">{subtitle}</p>}
                    </div>
                    {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
                </header>
                {children}
            </div>
        </div>
    );
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
    return (
        <div role="alert" className="flex items-center gap-3 text-sm text-destructive">
            <span>{message}</span>
            {onRetry && (
                <button type="button" onClick={onRetry} className="underline underline-offset-4">
                    Try again
                </button>
            )}
        </div>
    );
}

export function LoadingNotice({ label = "Loading…" }: { label?: string }) {
    return (
        <p role="status" className="text-sm text-subtle">
            {label}
        </p>
    );
}
