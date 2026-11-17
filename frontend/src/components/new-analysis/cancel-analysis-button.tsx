import { Info } from "lucide-react";
import { CancelButtonCore } from "@/components/new-analysis/cancel-button-core";

export interface CancelAnalysisButtonProps {
    onCancel: () => void;
    /** Parent-controlled (FE-05C Clarification 3) — disables the button and swaps the label to "Cancelling…" while true. */
    isCancelling?: boolean;
}

/**
 * Content for the Cancel Area sidebar slot (FE-05A's AnalysisProgressLayout
 * already owns the surrounding card chrome — FE-05C Clarification 1): an
 * outlined button with destructive-intent styling, plus the reassuring
 * explanatory note shown underneath (FE-05C subtask 4). The button itself is
 * the shared `CancelButtonCore` (also used by `AnalysisProgressLayout`) so
 * the two "Cancel analysis" surfaces don't maintain independent markup.
 */
export function CancelAnalysisButton({ onCancel, isCancelling = false }: CancelAnalysisButtonProps) {
    return (
        <div className="flex flex-col items-center gap-3">
            <CancelButtonCore
                label={isCancelling ? "Cancelling…" : "Cancel analysis"}
                onClick={onCancel}
                disabled={isCancelling}
                destructive
            />
            <p className="flex items-center justify-center gap-2 text-center text-xs text-subtle">
                <Info aria-hidden="true" className="size-3.5 shrink-0" />
                <span>You can safely leave this page.</span>
            </p>
        </div>
    );
}

