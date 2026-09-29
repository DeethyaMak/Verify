import { Loader2, Wand2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FormatCodeButtonProps {
    onClick?: () => void;
    disabled?: boolean;
    isLoading?: boolean;
    className?: string;
}

export function FormatCodeButton({
    onClick,
    disabled,
    isLoading,
    className,
}: FormatCodeButtonProps) {
    return (
        <button
            type="button"
            aria-label="Format code"
            title="Format code"
            aria-busy={isLoading}
            disabled={disabled || isLoading}
            onClick={onClick}
            className={cn(
                "inline-flex items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-text transition-colors hover:border-line-strong hover:bg-surface-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
                className
            )}
        >
            {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Format code</span>
        </button>
    );
}
