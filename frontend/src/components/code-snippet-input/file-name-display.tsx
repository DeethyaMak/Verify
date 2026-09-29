import { cn } from "@/lib/utils";

export interface FileNameDisplayProps {
    fileName: string;
    className?: string;
}

export function FileNameDisplay({ fileName, className }: FileNameDisplayProps) {
    return (
        <div
            data-testid="file-name-display"
            className={cn(
                "truncate font-mono text-xs font-medium tracking-[0.02em] text-text-muted",
                className
            )}
            title={fileName}
        >
            {fileName}
        </div>
    );
}
