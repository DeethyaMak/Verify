import { useState } from "react";

import { useAuth } from "@/components/auth/auth-context";
import { PageFrame } from "@/components/history/page-frame";
import { Button } from "@/components/ui/button";

/** Settings page where a signed-in user can change their display name. */
export function SettingsPage() {
    const { user, updateDisplayName } = useAuth();

    // Fill the box with their current name if they already have one
    const currentName = user?.user_metadata?.full_name || "";

    const [name, setName] = useState(currentName);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    async function handleSave(event: React.FormEvent) {
        event.preventDefault(); // stop the page from reloading
        setMessage("");
        setError("");

        const newName = name.trim();

        if (newName === "") {
            setError("Enter a display name.");
            return;
        }
        if (newName.length > 50) {
            setError("Use 50 characters or fewer.");
            return;
        }

        setSaving(true);
        try {
            await updateDisplayName(newName);
            setName(newName);
            setMessage("Saved.");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Something went wrong.");
        }
        setSaving(false);
    }

    return (
        <PageFrame title="Settings" subtitle="Change how Verify works for you." data-testid="settings-page">
            <form
                onSubmit={handleSave}
                className="flex max-w-xl flex-col gap-3 rounded-2xl border border-line bg-surface-raised p-5"
            >
                <label htmlFor="display-name" className="text-[17px] font-medium text-foreground">
                    Display name
                </label>
                <p className="text-sm text-subtle">Shown in the sidebar and on your Profile page.</p>

                <input
                    id="display-name"
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="e.g., Josh Bates"
                    className="h-10 w-full rounded-md border border-line bg-surface px-3 text-sm text-foreground"
                />

                {error !== "" && (
                    <p role="alert" className="text-sm text-destructive">
                        {error}
                    </p>
                )}
                {message !== "" && (
                    <p role="status" className="text-sm text-foreground">
                        {message}
                    </p>
                )}

                <div>
                    <Button type="submit" disabled={saving}>
                        {saving ? "Saving..." : "Save"}
                    </Button>
                </div>
            </form>
        </PageFrame>
    );
}