import { LogOut } from "lucide-react";

import { displayName, useAuth } from "@/components/auth/auth-context";
import { PageFrame } from "@/components/history/page-frame";
import { Button } from "@/components/ui/button";
import { formatTimestamp } from "@/lib/formatting";

/** Settings page. For now it holds a small profile card: who is signed in, and a way to sign out. */
export function SettingsPage() {
    const { user, signOut } = useAuth();

    return (
        <PageFrame title="Settings" subtitle="Your account details." data-testid="settings-page">
            {user && (
                <section
                    data-testid="profile-card"
                    aria-labelledby="profile-heading"
                    className="flex max-w-xl flex-col gap-5 rounded-2xl border border-line bg-surface-raised p-5"
                >
                    <h2 id="profile-heading" className="text-[17px] font-medium text-foreground">
                        Profile
                    </h2>

                    <div className="flex items-center gap-4">
                        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand/20 text-sm font-medium text-brand-soft">
                            {displayName(user).slice(0, 2).toUpperCase()}
                        </span>
                        <div className="flex min-w-0 flex-col">
                            <span className="truncate text-base font-medium text-foreground">{displayName(user)}</span>
                            <span className="truncate text-sm text-subtle">{user.email}</span>
                        </div>
                    </div>

                    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                        <dt className="text-subtle">Email</dt>
                        <dd className="truncate text-foreground">{user.email ?? "Not set"}</dd>
                        {user.created_at && (
                            <>
                                <dt className="text-subtle">Member since</dt>
                                <dd className="text-foreground">{formatTimestamp(user.created_at)}</dd>
                            </>
                        )}
                    </dl>

                    <div>
                        <Button variant="outline" onClick={() => void signOut()}>
                            <LogOut aria-hidden="true" />
                            Sign out
                        </Button>
                    </div>
                </section>
            )}
        </PageFrame>
    );
}
