/**
 * Temporary presentation-only account summary data, shared between the
 * desktop sidebar and the narrow-screen navigation drawer so both
 * surfaces always show the same placeholder account information. Auth
 * does not exist yet; this is static reference data
 * (docs/issues/Code Snippet.png) until a later account/auth ticket wires
 * up a real signed-in user and any dropdown/menu behavior.
 */
export const PLACEHOLDER_ACCOUNT = {
    initials: "AK",
    name: "Alex Kim",
    subtitle: "Developer workspace",
};
