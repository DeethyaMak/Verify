import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * The browser's Supabase client, used for sign-in only (the anon key is public by design; all data
 * goes through the FastAPI backend). Null when the env vars are missing, so the app still runs
 * without accounts. Kept in its own file because Jest cannot parse `import.meta`.
 */
export const supabase = url && anonKey ? createClient(url, anonKey) : null;
