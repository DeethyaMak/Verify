import { analyze, CYCLE_FILES, expect, pasteSnippet, RISKY_PYTHON, test, uploadSources } from "./fixtures";
import { SERVICES_URL } from "./urls";

test.describe("without signing in", () => {
    test("analyzes a pasted snippet, and explains why it can't be exported", async ({ page }) => {
        await page.goto("/");
        await expect(page).toHaveURL(/\/new-analysis$/);

        await pasteSnippet(page, RISKY_PYTHON);
        await analyze(page);

        const results = page.getByTestId("analysis-results");
        await expect(results).toContainText("Calling eval on user input allows code injection.");
        // The standard is attached by the backend's own tagging, not by the model.
        await expect(results).toContainText("CWE-94");
        await expect(results).toContainText("Line 2");

        await expect(page.getByRole("button", { name: "Export report" })).toBeDisabled();
        await expect(page.getByText("To export a report, sign in before you run an analysis.")).toBeVisible();
        await expect(page.getByTestId("fix-sign-in-hint")).toBeVisible();
    });

    test("reports a circular import and a model finding across uploaded files", async ({ page }) => {
        await page.goto("/new-analysis");
        await uploadSources(page, CYCLE_FILES);
        await analyze(page);

        const project = page.getByTestId("project-findings");
        await expect(project).toContainText("Circular import between orders.py and users.py.");
        await expect(project).toContainText("Static check");
        await expect(project).toContainText("error handling differs between these files");
        await expect(page.getByTestId("file-review")).toHaveCount(2);
        await expect(page.getByRole("list", { name: "Issues in users.py" })).toContainText("SQL injection");
    });

    test("shows how well each finding is supported, and totals by category", async ({ page }) => {
        await page.goto("/new-analysis");
        await uploadSources(page, CYCLE_FILES);
        await analyze(page);

        // The circular import is the backend's own check; the cross-file model finding is between linked files;
        // the model's SQL injection finding names nothing written near its line.
        const verification = page.getByTestId("verification-status-panel");
        for (const status of ["verified", "review", "unverified"]) {
            await expect(verification.getByTestId(`verification-count-${status}`).locator("dd")).toHaveText("1");
        }
        const chipOn = (text: string) => page.locator("li").filter({ hasText: text }).getByTestId("verification-chip");
        await expect(chipOn("Circular import")).toHaveText("Verified");
        await expect(chipOn("error handling differs")).toHaveText("Review");
        await expect(chipOn("SQL injection")).toHaveText("Unverified");

        const categories = page.getByTestId("categories-panel");
        await expect(categories).toContainText("3 total");
        for (const name of ["Security", "Dependencies", "Consistency"]) await expect(categories).toContainText(name);
    });

    test("repairs a malformed model reply", async ({ page }) => {
        await page.goto("/new-analysis");
        await uploadSources(page, [{ name: "broken_reply.py", content: `# E2E_BROKEN_JSON\n${RISKY_PYTHON}` }]);
        await analyze(page);

        await expect(page.getByTestId("analysis-results")).toContainText("allows code injection");
    });

    test("shows a failed analysis and keeps the input for editing", async ({ page }) => {
        await page.goto("/new-analysis");
        await uploadSources(page, [{ name: "fails.py", content: "# E2E_MODEL_FAILURE\nx = 1\n" }]);
        await analyze(page);

        await expect(page.getByTestId("analysis-error")).toContainText("The review failed. Please try again.");
        await expect(page.getByTestId("analysis-stage-row").filter({ hasText: "Reviewing files" })).toContainText("Failed");
        await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
        await page.getByRole("button", { name: "Edit input" }).click();
        await expect(page.getByRole("list", { name: "Selected files" })).toContainText("fails.py");
    });

    test("shows the backend's real progress while an analysis runs", async ({ page }) => {
        await page.goto("/new-analysis");
        await uploadSources(page, [{ name: "slow.py", content: "# E2E_SLOW_MODEL\nx = 1\n" }]);
        await analyze(page);

        const stage = (name: string) => page.getByTestId("analysis-stage-row").filter({ hasText: name });
        await expect(stage("Reviewing files")).toHaveAttribute("data-status", "running");
        await expect(stage("Reading files")).toHaveAttribute("data-status", "completed");
        await expect(stage("Reading files")).toContainText(/\d+\.\ds/);
        await expect(stage("Saving to history")).toHaveCount(0); // a guest's analysis isn't saved
        await expect(page.getByTestId("analysis-percent")).toHaveText("10%");
        await expect(page.getByRole("progressbar", { name: "Analysis progress" })).toHaveAttribute("aria-valuenow", "10");
        await expect(page.getByTestId("live-signals-card")).toContainText("Files indexed1 / 1");

        await expect(page.getByTestId("analysis-results")).toBeVisible();
    });

    test("cancelling stops the backend job, so waiting files never reach the model", async ({ page, request }) => {
        const marker = `E2E_CANCEL_${Date.now()}`;
        // The backend reviews three files at a time, so the fourth is still waiting when we cancel.
        const files = [1, 2, 3, 4].map((n) => ({ name: `slow_${n}.py`, content: `# E2E_SLOW_MODEL ${marker}\nx = ${n}\n` }));
        const asked = async () => (await (await request.get(`${SERVICES_URL}/e2e/llm-calls?marker=${marker}`)).json()).length;
        await page.goto("/new-analysis");
        await uploadSources(page, files);
        await analyze(page);
        await expect.poll(asked).toBe(3);

        const [cancelled] = await Promise.all([
            page.waitForResponse((response) => response.url().endsWith("/cancel")),
            page.getByRole("button", { name: "Cancel analysis" }).click(),
        ]);

        expect(cancelled.status()).toBe(200);
        expect((await cancelled.json()).status).toBe("cancelled");
        await expect(page.getByTestId("new-analysis-page")).toBeVisible();
        await expect(page.getByRole("list", { name: "Selected files" })).toContainText("slow_4.py");
        await page.waitForTimeout(5000); // the three slow answers have arrived by now
        expect(await asked()).toBe(3);
        await expect(page.getByTestId("new-analysis-page")).toBeVisible();
    });

    test("cancels a guest's analysis when they leave the page", async ({ page }) => {
        await page.goto("/new-analysis");
        await uploadSources(page, [{ name: "left.py", content: "# E2E_SLOW_MODEL\nx = 1\n" }]);
        await analyze(page);
        await expect(page.getByTestId("analysis-percent")).toBeVisible();

        const [cancelled] = await Promise.all([
            page.waitForResponse((response) => response.url().endsWith("/cancel")),
            page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Documentation" }).click(),
        ]);

        expect((await cancelled.json()).status).toBe("cancelled");
    });

    test("rejects a file type the app doesn't support", async ({ page, request }) => {
        await page.goto("/new-analysis");
        await uploadSources(page, [{ name: "notes-E2E_UNSUPPORTED.exe", content: "not code" }]);

        await expect(page.getByTestId("file-upload-panel").getByRole("status")).toContainText(/unsupported/i);
        await expect(page.getByRole("button", { name: "Analyze Code" })).toBeDisabled();
        const calls = await request.get(`${SERVICES_URL}/e2e/llm-calls?marker=E2E_UNSUPPORTED`);
        expect(await calls.json()).toEqual([]);
    });

    test("stops after the free analyses are used up", async ({ page }) => {
        await page.goto("/new-analysis");
        // The stand-in backend allows two free analyses per device.
        for (let used = 0; used < 2; used++) {
            await uploadSources(page, [{ name: "free.py", content: "x = 1\n" }]);
            await analyze(page);
            await expect(page.getByTestId("analysis-results")).toBeVisible();
            await page.getByRole("button", { name: "New analysis" }).first().click();
        }

        await uploadSources(page, [{ name: "free.py", content: "x = 1\n" }]);
        await analyze(page);

        await expect(page.getByTestId("analysis-error")).toContainText("used all your free analyses");
        await page.getByRole("link", { name: "Sign in to continue" }).click();
        await expect(page.getByTestId("login-page")).toBeVisible();
    });

    test("sends private pages to sign-in, but leaves documentation open", async ({ page }) => {
        for (const path of ["/projects", "/history", "/settings", "/profile"]) {
            await page.goto(path);
            await expect(page, path).toHaveURL(/\/login$/);
        }
        await page.goto("/documentation");
        await expect(page.getByTestId("documentation-page")).toBeVisible();
    });
});
