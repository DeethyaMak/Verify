import { cn } from "@/lib/utils";

export interface UserAvatarProps {
    /** Display name used to derive the initials. */
    name: string;
    className?: string;
}

function initialsOf(name: string): string {
    return name.slice(0, 2).toUpperCase();
}

/**
 * Compact circular initials avatar shared by the account row and its menu trigger.
 * No avatar-image support in this ticket (FE-NAV-03 design clarifications #4) — initials only.
 */
export function UserAvatar({ name, className }: UserAvatarProps) {
    return (
        <span
            className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-full bg-brand/20 text-xs font-medium text-brand-soft",
                className
            )}
        >
            {initialsOf(name)}
        </span>
    );
}
