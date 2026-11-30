import { defineConfig, devices } from "@playwright/test";

import { API_URL, APP_URL, SERVICES_URL } from "./e2e/urls";

const APP_PORT = new URL(APP_URL).port;

/**
 * Browser tests: the real frontend and the real backend, with local stand-ins for Supabase and OpenRouter
 * (backend/e2e/server.py). They need no keys, use no model quota and touch no real data.
 * They run in the installed Google Chrome. Ports differ from `npm run dev`, and a server already running is
 * never reused, so the tests cannot end up talking to a developer's real backend.
 */
export default defineConfig({
    testDir: "./e2e",
    testMatch: "**/*.spec.ts",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: 0,
    workers: 2,
    timeout: 45_000,
    expect: { timeout: 10_000 },
    reporter: [["list"], ["html", { open: "never" }]],
    use: {
        baseURL: APP_URL,
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
        // A service worker could send requests the network guard in e2e/fixtures.ts never sees.
        serviceWorkers: "block",
    },
    projects: [
        { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" }, testIgnore: "**/mobile.spec.ts" },
        { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" }, testMatch: "**/mobile.spec.ts" },
    ],
    webServer: [
        {
            command: "../backend/venv/bin/python ../backend/e2e/server.py",
            url: `${API_URL}/health`,
            reuseExistingServer: false,
            env: {
                E2E_API_PORT: new URL(API_URL).port,
                E2E_SERVICES_PORT: new URL(SERVICES_URL).port,
                E2E_APP_ORIGIN: APP_URL,
            },
        },
        {
            command: `npx vite --host 127.0.0.1 --port ${APP_PORT} --strictPort`,
            url: APP_URL,
            reuseExistingServer: false,
            // These win over frontend/.env, so the browser signs in against the stand-in, not the real project.
            env: {
                VITE_SUPABASE_URL: SERVICES_URL,
                VITE_SUPABASE_ANON_KEY: "e2e-anon-key",
                API_PROXY_TARGET: API_URL,
            },
        },
    ],
});
