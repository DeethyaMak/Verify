import { FileCode2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FileNameDisplayProps {
    fileName: string;
    className?: string;
    /** Shows a pending-analysis indicator next to the file name. Hide this once the snippet has been analyzed. */
    showStatusDot?: boolean;
}

export function FileNameDisplay({ fileName, className, showStatusDot = true }: FileNameDisplayProps) {
    return (
        <div
            data-testid="file-name-display"
            className={cn("flex min-w-0 items-center gap-2", className)}
            title={fileName}
        >
            <FileCode2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-brand" />
            <span className="truncate font-mono text-xs font-medium tracking-[0.02em] text-text-muted">
                {fileName}
            </span>
            {showStatusDot && (
                <span
                    aria-hidden="true"
                    data-testid="file-name-status-dot"
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand"
                />
            )}
        </div>
    );
}
