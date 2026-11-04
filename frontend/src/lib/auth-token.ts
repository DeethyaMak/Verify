/**
 * Where lib/api.ts finds the signed-in user's access token. AuthProvider registers the getter, so
 * the API layer never imports the Supabase client (and stays easy to test).
 */
type TokenGetter = () => Promise<string | null>;

let getToken: TokenGetter = async () => null;

export function setAccessTokenGetter(getter: TokenGetter | null): void {
    getToken = getter ?? (async () => null);
}

export async function getAccessToken(): Promise<string | null> {
    try {
        return await getToken();
    } catch {
        return null; // a broken session should not block anonymous use
    }
}
