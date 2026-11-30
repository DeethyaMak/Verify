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
        await page.goto("/new-analysis");
        expect(await page.evaluate(() => document.documentElement.clientWidth)).toBe(page.viewportSize()!.width);
        expect(await page.evaluate(pageOverflow)).toBeLessThanOrEqual(0);

        await uploadSources(page, [{ name: "phone.py", content: RISKY_PYTHON }]);
        await analyze(page);

        await expect(page.getByTestId("analysis-results")).toContainText("allows code injection");
        expect(await page.evaluate(pageOverflow)).toBeLessThanOrEqual(0);
    });
});
