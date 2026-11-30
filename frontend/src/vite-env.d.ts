/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** The deployed backend's address. Leave unset locally, where the dev server proxies /api. */
    readonly VITE_API_BASE?: string;
}
