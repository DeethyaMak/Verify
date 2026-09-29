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
                "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-text-muted transition-colors hover:border-line-strong hover:bg-surface-strong hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
                className
            )}
        >
            {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
        </button>
    );
}
