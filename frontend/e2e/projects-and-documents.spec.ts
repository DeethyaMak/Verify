import { randomUUID } from "node:crypto";

import { analyze, asUploads, expect, RISKY_PYTHON, signIn, test, uploadSources } from "./fixtures";
import { SERVICES_URL } from "./urls";

test.describe("projects and documents", () => {
    test("creates a project, analyzes it, and applies a suggested fix as a new version", async ({ page, account }) => {
        await signIn(page, account);
        await page.getByRole("link", { name: "Projects" }).click();
        await page.getByRole("button", { name: "New project" }).click();
        await page.getByLabel("Project name").fill("Calculator");
        await page.getByRole("button", { name: "Create project" }).click();
        await expect(page.getByTestId("project-detail-page")).toBeVisible();

        await page.getByLabel("Add files to the project").setInputFiles(
            asUploads([{ name: "calc.py", content: RISKY_PYTHON }]),
        );
        await expect(page.getByTestId("project-file-row")).toContainText("calc.py");
        await page.getByRole("button", { name: "Analyze project" }).click();

        await expect(page.getByTestId("saved-analysis-page")).toContainText("allows code injection");
        await page.getByRole("button", { name: /^Suggest a fix for the security issue on line 2/ }).click();
        const preview = page.getByTestId("fix-preview");
        await expect(preview).toContainText("return int(user_input)");
        await expect(preview).toContainText("Written by the model, which can be wrong.");
        await preview.getByRole("button", { name: "Apply fix" }).click();

        await expect(page.getByText("Fix applied and saved as a new version.")).toBeVisible();
        await page.getByRole("link", { name: "View versions" }).click();
        await expect(page.getByTestId("project-detail-page")).toContainText("Fix security issue at calc.py:2");
    });

    test("saves analyzed files to a new project from the results", async ({ page, account }) => {
        await signIn(page, account);
        await uploadSources(page, [{ name: "saved.py", content: RISKY_PYTHON }]);
        await analyze(page);

        await page.getByRole("button", { name: "Save to project" }).click();
        await page.getByLabel("New project name").fill("From results");
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await page.getByRole("link", { name: "Open project" }).click();

        await expect(page.getByTestId("project-file-row")).toContainText("saved.py");
    });

    test("judges code against a document you add", async ({ page, account, request }) => {
        const rule = `Every function needs a docstring. Rule ${randomUUID()}.`;
        await signIn(page, account);
        await page.goto("/documentation");
        await page.getByRole("tab", { name: /My Documentation/ }).click();
        await page.getByRole("tab", { name: "Paste text" }).click();
        await page.getByLabel("Name", { exact: true }).fill("Team standards");
        await page.getByLabel("Text", { exact: true }).fill(rule);
        await page.getByTestId("document-form").getByRole("button", { name: "Add document" }).click();
        await expect(page.getByTestId("document-row")).toContainText("Team standards");

        await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "New Analysis" }).click();
        await page.getByRole("checkbox", { name: /Team standards/ }).check();
        await uploadSources(page, [{ name: "documented.py", content: RISKY_PYTHON }]);
        await analyze(page);

        await expect(page.getByTestId("analysis-results")).toBeVisible();
        await expect(page.getByText("Team standards").first()).toBeVisible();
        // The document's text reached the model, not just its name.
        const calls = await request.get(`${SERVICES_URL}/e2e/llm-calls?marker=${encodeURIComponent(rule)}`);
        expect((await calls.json()).length).toBeGreaterThan(0);
    });
});
