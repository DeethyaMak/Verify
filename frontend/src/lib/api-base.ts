/** The dev server forwards this path to the local backend (see vite.config.ts). */
const DEV_PROXY_PATH = "/api";

/**
 * Where API requests go. Unset or blank keeps the dev-server proxy. A deployed frontend sets the backend's
 * address (VITE_API_BASE), and a trailing slash is dropped because request paths start with one.
 */
export function resolveApiBase(configured: string | undefined): string {
    return configured?.trim().replace(/\/+$/, "") || DEV_PROXY_PATH;
}
