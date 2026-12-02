import { readFile } from "node:fs/promises";

import type { Download, Page } from "@playwright/test";

import { analyze, CYCLE_FILES, expect, pasteSnippet, RISKY_PYTHON, signIn, test, uploadSources } from "./fixtures";
import { API_URL, SERVICES_URL } from "./urls";

async function exportReport(page: Page): Promise<{ download: Download; text: string }> {
    const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: "Export report" }).click(),
    ]);
    return { download, text: await readFile(await download.path(), "utf8") };
}

const REPORT_NAME = /^verify-report-([0-9a-f-]{36})\.md$/;

test.describe("history and report export", () => {
    test("downloads a report for a new analysis, then again from History", async ({ page, account }) => {
        await signIn(page, account);
        await pasteSnippet(page, RISKY_PYTHON);
        await analyze(page);
        await expect(page.getByTestId("analysis-results")).toContainText("allows code injection");

        const fresh = await exportReport(page);
        expect(fresh.download.suggestedFilename()).toMatch(REPORT_NAME);
        expect(fresh.text).toContain("Calling eval on user input allows code injection.");
        expect(fresh.text).not.toContain("def run(user_input)"); // a report never contains the source
        await expect(page.getByText(`Download started: ${fresh.download.suggestedFilename()}`)).toBeVisible();

        await page.getByRole("link", { name: "History" }).click();
        await expect(page.getByTestId("analysis-row")).toHaveCount(1);
        await page.getByTestId("analysis-row").getByRole("link").click();
        await expect(page.getByTestId("saved-analysis-page")).toContainText("allows code injection");
        // The status was saved with the finding, not worked out again.
        await expect(page.getByTestId("saved-analysis-page").getByTestId("verification-chip")).toHaveText("Review");

        const saved = await exportReport(page);
        expect(saved.download.suggestedFilename()).toBe(fresh.download.suggestedFilename());
        expect(saved.text).toBe(fresh.text);
    });

    test("saves a signed-in user's analysis even if they leave while it runs", async ({ page, account }) => {
        const cancels: string[] = [];
        page.on("request", (sent) => {
            if (sent.url().endsWith("/cancel")) cancels.push(sent.url());
        });
        await signIn(page, account);
        await uploadSources(page, [{ name: "keeps_going.py", content: `# E2E_SLOW_MODEL\n${RISKY_PYTHON}` }]);
        await analyze(page);
        await expect(page.getByTestId("analysis-stage-row").filter({ hasText: "Saving to history" })).toBeVisible();

        await page.getByRole("link", { name: "History" }).click();
        await expect(page.getByText("You have no saved analyses yet.")).toBeVisible();

        await expect(async () => {
            await page.reload();
            await expect(page.getByTestId("analysis-row")).toHaveCount(1, { timeout: 1000 });
        }).toPass({ timeout: 20_000 });
        expect(cancels).toEqual([]);
    });

    test("saves nothing when a signed-in user cancels", async ({ page, account }) => {
        await signIn(page, account);
        await uploadSources(page, [{ name: "dropped.py", content: `# E2E_SLOW_MODEL\n${RISKY_PYTHON}` }]);
        await analyze(page);
        await expect(page.getByTestId("analysis-percent")).toBeVisible();

        await page.getByRole("button", { name: "Cancel analysis" }).click();
        await expect(page.getByTestId("new-analysis-page")).toBeVisible();
        await page.waitForTimeout(5000); // long enough for the slow model's answer to arrive and be dropped

        await page.getByRole("link", { name: "History" }).click();
        await expect(page.getByText("You have no saved analyses yet.")).toBeVisible();
    });

    test("includes cross-file findings in a multi-file report", async ({ page, account }) => {
        await signIn(page, account);
        await uploadSources(page, CYCLE_FILES);
        await analyze(page);
        await expect(page.getByTestId("project-findings")).toContainText("Circular import");

        const { text } = await exportReport(page);

        expect(text).toContain("Circular import between");
        expect(text).toContain("orders.py");
        expect(text).toContain("users.py");
        expect(text).toContain("SQL injection");
    });

    test("shows a failed export and lets you retry", async ({ page, account }) => {
        await signIn(page, account);
        await uploadSources(page, [{ name: "retry.py", content: RISKY_PYTHON }]);
        await analyze(page);
        await expect(page.getByTestId("analysis-results")).toBeVisible();

        await page.route("**/analyses/*/export*", (route) =>
            route.fulfill({ status: 500, json: { detail: "Could not export the report.", code: "export_failed" } }),
        );
        await page.getByRole("button", { name: "Export report" }).click();
        await expect(page.getByRole("alert")).toContainText("Could not export the report.");

        await page.unroute("**/analyses/*/export*");
        const [download] = await Promise.all([
            page.waitForEvent("download"),
            page.getByRole("button", { name: "Try again" }).click(),
        ]);
        expect(download.suggestedFilename()).toMatch(REPORT_NAME);
    });

    test("deletes a saved analysis only after confirming", async ({ page, account }) => {
        await signIn(page, account);
        await uploadSources(page, [{ name: "delete_me.py", content: RISKY_PYTHON }]);
        await analyze(page);
        await expect(page.getByTestId("analysis-results")).toBeVisible();
        await page.getByRole("link", { name: "History" }).click();

        const row = page.getByTestId("analysis-row");
        await row.getByRole("button", { name: /^Delete analysis/ }).click();
        await row.getByRole("button", { name: "Cancel" }).click();
        await expect(row).toHaveCount(1);

        await row.getByRole("button", { name: /^Delete analysis/ }).click();
        await row.getByRole("button", { name: "Confirm delete" }).click();

        await expect(row).toHaveCount(0);
        await expect(page.getByText("You have no saved analyses yet.")).toBeVisible();
    });

    test("never shows or exports another user's analysis", async ({ page, account, browser, request }) => {
        await signIn(page, account);
        await uploadSources(page, [{ name: "private.py", content: RISKY_PYTHON }]);
        await analyze(page);
        const { download } = await exportReport(page);
        const analysisId = REPORT_NAME.exec(download.suggestedFilename())![1];

        // Someone who is not signed in.
        const anonymous = await request.get(`${API_URL}/analyses/${analysisId}/export?format=md`);
        expect(anonymous.status()).toBe(401);

        // A second signed-in user, in a separate browser session.
        const other = { email: `other-${account.email}`, password: account.password };
        await request.post(`${SERVICES_URL}/e2e/users`, { data: other });
        const otherContext = await browser.newContext();
        const otherPage = await otherContext.newPage();
        await signIn(otherPage, other);
        let token = "";
        otherPage.on("request", (sent) => {
            token = sent.headers()["authorization"] ?? token;
        });
        await otherPage.goto(`/history/${analysisId}`);
        await expect(otherPage.getByRole("alert")).toContainText(/not found/i);
        await expect(otherPage.getByTestId("saved-analysis-page")).not.toContainText("private.py");

        const stolen = await request.get(`${API_URL}/analyses/${analysisId}/export?format=md`, {
            headers: { Authorization: token },
        });
        expect(token).toMatch(/^Bearer /);
        expect(stolen.status()).toBe(404);
        await otherContext.close();
    });
});
