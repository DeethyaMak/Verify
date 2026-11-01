/**
 * A persistent, anonymous id for this browser, used to enforce the free-analysis cap for
 * signed-out visitors (FE-NAV-03, Guest/Limited-Access Mode). Sent as the `X-Device-Id` header on
 * every API request; the backend ignores it for signed-in callers.
 */

const STORAGE_KEY = "verify:device-id";

function createUuid(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    // Fallback UUID v4 for environments without crypto.randomUUID.
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
        const random = (Math.random() * 16) | 0;
        const value = char === "x" ? random : (random & 0x3) | 0x8;
        return value.toString(16);
    });
}

/** Returns this browser's device id, generating and persisting one on first use. */
export function getDeviceId(): string {
    try {
        const existing = localStorage.getItem(STORAGE_KEY);
        if (existing) {
            return existing;
        }
        const created = createUuid();
        localStorage.setItem(STORAGE_KEY, created);
        return created;
    } catch {
        // Storage unavailable (e.g. private browsing) — still usable, just not persisted across
        // page loads; a fresh id each time only means the guest cap can't track that visitor.
        return createUuid();
    }
}
