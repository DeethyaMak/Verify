import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ValidationMessageProps {
    /** The validation/error message to display. Renders nothing when null. */
    message: string | null;
    className?: string;
}

/**
 * Small, presentational, reusable inline validation/error message for the
 * code snippet input, per the "verify-code-snippet-ui" design skill's error
 * state guidance: restrained destructive coloring, no heavy shadow/glow, and
 * an accessible "polite" live region rather than a disruptive alert.
 */
export function ValidationMessage({ message, className }: ValidationMessageProps) {
    if (!message) {
        return null;
    }

    return (
        <div
            data-testid="validation-message"
            role="status"
            aria-live="polite"
            className={cn(
                "flex items-center gap-2 border-t border-line bg-surface-raised px-3 py-2 text-xs text-destructive",
                className
            )}
        >
            <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>{message}</span>
        </div>
    );
}
