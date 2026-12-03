import { analyze, expect, RISKY_PYTHON, test, uploadSources } from "./fixtures";

const pageOverflow = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;

test.describe("on a phone-sized screen", () => {
    test("navigates with the menu", async ({ page }) => {
        await page.goto("/new-analysis");
        await page.getByRole("button", { name: /menu|navigation/i }).click();
        await page.getByRole("dialog").getByRole("link", { name: "Documentation" }).click();

        await expect(page.getByTestId("documentation-page")).toBeVisible();
        await expect(page.getByRole("dialog")).toHaveCount(0);
    });

    test("runs an analysis without sideways scrolling", async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 740 }); // a narrow phone: where overflow shows first
        await page.goto("/new-analysis");
        expect(await page.evaluate(() => document.documentElement.clientWidth)).toBe(page.viewportSize()!.width);
        expect(await page.evaluate(pageOverflow)).toBeLessThanOrEqual(0);

        await uploadSources(page, [{ name: "phone.py", content: `# E2E_SLOW_MODEL\n${RISKY_PYTHON}` }]);
        await analyze(page);
        await expect(page.getByTestId("analysis-percent")).toBeVisible();
        await expect(page.getByTestId("analysis-stage-list")).toBeVisible();
        expect(await page.evaluate(pageOverflow)).toBeLessThanOrEqual(0);
        // The page clips rather than scrolls what is too wide, so check the panels and the percentage themselves.
        for (const id of ["analysis-progress-card", "analysis-percent", "cancel-analysis-card"]) {
            const box = (await page.getByTestId(id).boundingBox())!;
            expect(box.x + box.width, id).toBeLessThanOrEqual(page.viewportSize()!.width);
        }

        await expect(page.getByTestId("analysis-results")).toContainText("allows code injection");
        expect(await page.evaluate(pageOverflow)).toBeLessThanOrEqual(0);
        for (const id of ["verification-status-panel", "categories-panel", "verification-chip"]) {
            const box = (await page.getByTestId(id).boundingBox())!;
            expect(box.x + box.width, id).toBeLessThanOrEqual(page.viewportSize()!.width);
        }
    });
});
