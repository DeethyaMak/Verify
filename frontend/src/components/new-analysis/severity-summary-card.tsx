import { AlertTriangle, Info, XCircle } from "lucide-react";
import type { IssueSeverity } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface SeveritySummaryCardProps {
    severity: IssueSeverity;
    count: number;
    description: string;
}

const SEVERITY_LABEL: Record<IssueSeverity, string> = {
    error: "Error",
    warning: "Warning",
    info: "Info",
};

const SEVERITY_ICON: Record<IssueSeverity, typeof XCircle> = {
    error: XCircle,
    warning: AlertTriangle,
    info: Info,
};

const SEVERITY_STYLES: Record<IssueSeverity, string> = {
    error: "border-destructive/30 bg-destructive/10 text-destructive",
    warning: "border-warning/30 bg-warning/10 text-warning",
    info: "border-brand/30 bg-brand/10 text-brand-soft",
};

/**
 * One severity's finding count (FE-05D), styled after the reference's
 * severity summary cards. Severity is conveyed by an icon and text label,
 * not color alone.
 */
export function SeveritySummaryCard({ severity, count, description }: SeveritySummaryCardProps) {
    const Icon = SEVERITY_ICON[severity];
    return (
        <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface-raised p-4">
            <div
                className={cn(
                    "flex w-fit items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium uppercase tracking-wide",
                    SEVERITY_STYLES[severity]
                )}
            >
                <Icon className="size-3.5" aria-hidden="true" />
                {SEVERITY_LABEL[severity]}
            </div>
            <p className="font-sans text-3xl font-semibold text-foreground">{count}</p>
            <p className="text-sm text-subtle">{description}</p>
        </div>
    );
}
