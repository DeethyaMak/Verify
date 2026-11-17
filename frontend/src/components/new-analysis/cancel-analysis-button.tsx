import { Info, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface CancelAnalysisButtonProps {
    onCancel: () => void;
    /** Parent-controlled (FE-05C Clarification 3) — disables the button and swaps the label to "Cancelling…" while true. */
    isCancelling?: boolean;
}

/**
 * Content for the Cancel Area sidebar slot (FE-05A's AnalysisProgressLayout
 * already owns the surrounding card chrome — FE-05C Clarification 1): an
 * outlined button with destructive-intent styling, plus the reassuring
 * explanatory note shown underneath (FE-05C subtask 4).
 */
export function CancelAnalysisButton({ onCancel, isCancelling = false }: CancelAnalysisButtonProps) {
    return (
        <div className="flex flex-col gap-3">
            <Button
                variant="outline"
                className="w-full border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={onCancel}
                disabled={isCancelling}
            >
                <X aria-hidden="true" />
                {isCancelling ? "Cancelling…" : "Cancel analysis"}
            </Button>
            <p className="flex items-center gap-2 text-xs text-subtle">
                <Info aria-hidden="true" className="size-3.5 shrink-0" />
                You can safely leave this page.
            </p>
        </div>
    );
}
