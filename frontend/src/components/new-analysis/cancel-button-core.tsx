import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface CancelButtonCoreProps {
    label: string;
    onClick: () => void;
    disabled?: boolean;
    /** Destructive-intent (red border/text) styling, used by the standalone FE-05C `CancelAnalysisButton`. */
    destructive?: boolean;
}

/**
 * Shared outlined "Cancel"-style button, extracted so `AnalysisProgressLayout`
 * (production) and `CancelAnalysisButton` (standalone FE-05C sidebar) render
 * the same underlying button markup instead of two independent copies. Always
 * shows the leading X icon, matching the reference design; `destructive`
 * controls color only.
 */
export function CancelButtonCore({ label, onClick, disabled = false, destructive = false }: CancelButtonCoreProps) {
    return (
        <Button
            variant="outline"
            className={
                destructive
                    ? "w-full border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive"
                    : "w-full"
            }
            onClick={onClick}
            disabled={disabled}
        >
            <X aria-hidden="true" />
            {label}
        </Button>
    );
}
