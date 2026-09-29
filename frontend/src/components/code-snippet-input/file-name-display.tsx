import { FileCode2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type FileNameStatus = "pending" | "error";

export interface FileNameDisplayProps {
    fileName: string;
    className?: string;
    /**
     * Controls the small status dot next to the file name: `"pending"`
     * renders it in the brand color (analysis not yet run), `"error"`
     * renders it in the destructive color (invalid input). Omit to hide the
     * dot entirely (e.g. once the snippet has been analyzed).
     */
    status?: FileNameStatus;
}

export function FileNameDisplay({ fileName, className, status }: FileNameDisplayProps) {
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
            {status && (
                <span
                    aria-hidden="true"
                    data-testid="file-name-status-dot"
                    className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full",
                        status === "error" ? "bg-destructive" : "bg-brand"
                    )}
                />
            )}
        </div>
    );
}

