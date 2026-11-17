import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface CancelButtonCoreProps {
    label: string;
    onClick: () => void;
    disabled?: boolean;
    /**
     * Destructive-intent styling (red border/text + leading X icon), used by
     * the standalone FE-05C `CancelAnalysisButton`. `AnalysisProgressLayout`'s
     * inline cancel section keeps its existing plain-outline look (no
     * destructive color, no icon) by leaving this false — this component only
     * removes the duplicated button markup, it does not change either
     * caller's current visual behavior.
     */
    destructive?: boolean;
}

/**
 * Shared outlined "Cancel"-style button, extracted so `AnalysisProgressLayout`
 * (production) and `CancelAnalysisButton` (standalone FE-05C sidebar) render
 * the same underlying button markup instead of two independent copies.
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
            {destructive ? <X aria-hidden="true" /> : null}
            {label}
        </Button>
    );
}
