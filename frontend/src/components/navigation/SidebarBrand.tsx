import { ShieldCheck } from "lucide-react";

/**
 * Verify wordmark and subtitle shown at the top of the sidebar
 * (docs/issues/Code Snippet.png).
 */
export function SidebarBrand() {
    return (
        <div className="flex items-center gap-2.5 px-1" data-testid="sidebar-brand">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand text-white">
                <ShieldCheck className="size-5" aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-tight">
                <span className="text-sm font-semibold tracking-wide text-foreground">VERIFY</span>
                <span className="text-[10px] font-medium tracking-wider text-subtle">CODE INTELLIGENCE</span>
            </span>
        </div>
    );
}
