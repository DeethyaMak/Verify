import type { ReactNode } from "react";
import type { IssueSeverity } from "@/lib/api";
import { cn } from "@/lib/utils";

export const SEVERITY_ORDER: Record<IssueSeverity, number> = { error: 0, warning: 1, info: 2 };

const SEVERITY_STYLES: Record<IssueSeverity, string> = {
    error: "border-destructive/30 bg-destructive/10 text-destructive",
    warning: "border-warning/30 bg-warning/10 text-warning",
    info: "border-brand/30 bg-brand/10 text-brand-soft",
};

export function SeverityChip({ severity, children }: { severity: IssueSeverity; children: ReactNode }) {
    return (
        <span
            className={cn(
                "rounded-full border px-2 py-0.5 text-xs font-medium uppercase tracking-wide",
                SEVERITY_STYLES[severity]
            )}
        >
            {children}
        </span>
    );
}
