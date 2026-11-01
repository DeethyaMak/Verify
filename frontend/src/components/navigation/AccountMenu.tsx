import { DropdownMenu } from "radix-ui";
import { ChevronDown, LogOut, Settings, User as UserIcon } from "lucide-react";
import { Link } from "react-router-dom";
import type { User } from "@supabase/supabase-js";

import { displayName, useAuth } from "@/components/auth/auth-context";
import { UserAvatar } from "@/components/navigation/UserAvatar";
import { cn } from "@/lib/utils";

export interface AccountMenuProps {
    user: User;
    /** Additional classes applied to the trigger (e.g. divider/spacing). */
    className?: string;
    /** Test id for the trigger. Defaults to the desktop sidebar's id. */
    "data-testid"?: string;
}

const itemClassName =
    "flex min-h-11 items-center gap-2 rounded-md px-2.5 py-2 text-sm text-foreground outline-none data-[highlighted]:bg-surface";

/**
 * Account menu shared by the desktop sidebar and the narrow-screen navigation drawer (FE-NAV-03).
 * The whole account row is the trigger; opens upward so it never collides with the sidebar's
 * bottom edge. Replaces the old standalone sign-out icon button — Log out only lives here now.
 */
export function AccountMenu({ user, className, "data-testid": dataTestId = "sidebar-account-summary" }: AccountMenuProps) {
    const { signOut } = useAuth();
    const name = displayName(user);

    return (
        <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
                <button
                    type="button"
                    data-testid={dataTestId}
                    aria-label={`Account menu for ${name}`}
                    className={cn(
                        "group flex w-full items-center gap-2.5 rounded-md p-1.5 text-left outline-none hover:bg-surface-raised focus-visible:ring-2 focus-visible:ring-brand data-[state=open]:bg-brand/10 data-[state=open]:ring-1 data-[state=open]:ring-brand/40",
                        className
                    )}
                >
                    <UserAvatar name={name} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{name}</span>
                    <ChevronDown
                        aria-hidden="true"
                        className="size-4 shrink-0 rotate-180 text-subtle transition-transform group-data-[state=open]:rotate-0"
                    />
                </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    side="top"
                    align="start"
                    sideOffset={8}
                    className="z-50 w-[var(--radix-dropdown-menu-trigger-width)] rounded-xl border bg-surface-raised p-1 shadow-lg outline-none"
                >
                    <DropdownMenu.Item asChild>
                        <Link to="/profile" className={itemClassName}>
                            <UserIcon className="size-4" aria-hidden="true" />
                            Profile
                        </Link>
                    </DropdownMenu.Item>
                    <DropdownMenu.Item asChild>
                        <Link to="/settings" className={itemClassName}>
                            <Settings className="size-4" aria-hidden="true" />
                            Settings
                        </Link>
                    </DropdownMenu.Item>
                    <DropdownMenu.Separator className="my-1 h-px bg-border" />
                    <DropdownMenu.Item onSelect={() => void signOut()} className={cn(itemClassName, "cursor-pointer")}>
                        <LogOut className="size-4" aria-hidden="true" />
                        Log out
                    </DropdownMenu.Item>
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}
