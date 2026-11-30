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

        await expect(page.getByTestId("analysis-results")).toContainText("The review failed. Please try again.");
        await page.getByRole("button", { name: "Edit input" }).click();
        await expect(page.getByRole("list", { name: "Selected files" })).toContainText("fails.py");
    });

    test("can cancel an analysis that is still running", async ({ page }) => {
        await page.goto("/new-analysis");
        await uploadSources(page, [{ name: "slow.py", content: "# E2E_SLOW_MODEL\nx = 1\n" }]);
        await analyze(page);

        await expect(page.getByRole("progressbar", { name: "Analysis in progress" })).toBeVisible();
        await page.getByRole("button", { name: "Cancel analysis" }).click();

        await expect(page.getByTestId("new-analysis-page")).toBeVisible();
        await expect(page.getByRole("list", { name: "Selected files" })).toContainText("slow.py");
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
