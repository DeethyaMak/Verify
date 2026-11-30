import { randomUUID } from "node:crypto";

import { expect, test as base, type Page } from "@playwright/test";

import { SERVICES_URL } from "./urls";

/** The app under test, plus the CDN the code editor (Monaco) is loaded from. Everything else is blocked. */
const ALLOWED_HOSTS = new Set(["127.0.0.1", "localhost", "cdn.jsdelivr.net"]);

/**
 * The code editor library cancels its own pending work when the editor is removed, and the cancellation
 * surfaces as an uncaught "Canceled". Only that one, raised from inside the library, is ignored.
 */
function isEditorShutdownNoise(error: Error) {
    return /Canceled: Canceled/.test(`${error.message}\n${error.stack}`) && /\/npm\/monaco-editor@/.test(`${error.message}\n${error.stack}`);
}

export interface Account {
    email: string;
    password: string;
}

export const test = base.extend<{ guard: void; account: Account }>({
    // Runs for every test: a request to any other host (a real Supabase project, say) is stopped and fails the
    // test, and so does an uncaught error in the page.
    guard: [
        async ({ context }, use) => {
            const blocked: string[] = [];
            const pageErrors: string[] = [];
            await context.route("**/*", (route) => {
                const { hostname, origin } = new URL(route.request().url());
                if (ALLOWED_HOSTS.has(hostname)) return route.continue();
                blocked.push(origin);
                return route.abort();
            });
            context.on("page", (page) =>
                page.on("pageerror", (error) => {
                    if (!isEditorShutdownNoise(error)) pageErrors.push(error.message);
                }),
            );

            await use();

            expect(blocked, "requests to hosts outside the test setup").toEqual([]);
            expect(pageErrors, "uncaught errors in the page").toEqual([]);
        },
        { auto: true },
    ],

    /** A new account that exists only in the stand-in, so tests never share data. */
    account: async ({ request }, use) => {
        const account = { email: `user-${randomUUID()}@example.test`, password: `pw-${randomUUID()}` };
        const created = await request.post(`${SERVICES_URL}/e2e/users`, { data: account });
        expect(created.ok()).toBeTruthy();
        await use(account);
    },
});

export { expect };

export async function signIn(page: Page, account: Account) {
    await page.goto("/login");
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password").fill(account.password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByTestId("new-analysis-page")).toBeVisible();
}

/** Types into the real Monaco editor. `insertText` avoids the editor adding its own closing brackets. */
export async function pasteSnippet(page: Page, code: string) {
    await page.getByRole("tab", { name: "Paste code" }).click();
    const editor = page.getByTestId("code-editor-container").locator(".monaco-editor").first();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await editor.locator(".view-lines").click();
    await page.keyboard.insertText(code);
}

export async function analyze(page: Page) {
    const button = page.getByRole("button", { name: "Analyze Code" });
    await expect(button).toBeEnabled();
    await button.click();
}

export interface SourceFile {
    name: string;
    content: string;
}

export function asUploads(files: SourceFile[]) {
    return files.map((file) => ({ name: file.name, mimeType: "text/plain", buffer: Buffer.from(file.content) }));
}

export async function uploadSources(page: Page, files: SourceFile[]) {
    await page.getByLabel("Choose source files").setInputFiles(asUploads(files));
}

export const RISKY_PYTHON = "def run(user_input):\n    return eval(user_input)\n";

/** Two files that import each other, so the real import graph has a cycle to report. */
export const CYCLE_FILES: SourceFile[] = [
    { name: "orders.py", content: "from users import find_user\n\n\ndef place_order(user_id):\n    return find_user(user_id)\n" },
    {
        name: "users.py",
        content: 'from orders import place_order\n\n\ndef find_user(name):\n    return "SELECT * FROM users WHERE name = \'" + name + "\'"\n',
    },
];
