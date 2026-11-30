import { randomUUID } from "node:crypto";

import { expect, signIn, test } from "./fixtures";

test.describe("accounts", () => {
    test("rejects a wrong password, then returns to the page that asked for sign-in", async ({ page, account }) => {
        await page.goto("/history");
        await page.getByLabel("Email").fill(account.email);
        await page.getByLabel("Password").fill(`wrong-${randomUUID()}`);
        await page.getByRole("button", { name: "Sign in", exact: true }).click();
        await expect(page.getByRole("alert")).toContainText("Invalid login credentials");

        await page.getByLabel("Password").fill(account.password);
        await page.getByRole("button", { name: "Sign in", exact: true }).click();

        await expect(page).toHaveURL(/\/history$/);
        await expect(page.getByText("You have no saved analyses yet.")).toBeVisible();
    });

    test("creates an account and signs in", async ({ page }) => {
        await page.goto("/login");
        await page.getByRole("button", { name: "Create an account" }).click();
        await page.getByLabel("Email").fill(`new-${randomUUID()}@example.test`);
        await page.getByLabel("Password").fill(`pw-${randomUUID()}`);
        await page.getByRole("button", { name: "Create account", exact: true }).click();

        await expect(page.getByTestId("new-analysis-page")).toBeVisible();
    });

    test("asks for email confirmation when the account needs it", async ({ page }) => {
        await page.goto("/login");
        await page.getByRole("button", { name: "Create an account" }).click();
        await page.getByLabel("Email").fill(`confirm-${randomUUID()}@example.test`);
        await page.getByLabel("Password").fill(`pw-${randomUUID()}`);
        await page.getByRole("button", { name: "Create account", exact: true }).click();

        await expect(page.getByRole("status")).toContainText("Check your email to confirm your address");
        await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    });

    test("stays signed in after a reload, and logs out", async ({ page, account }) => {
        await signIn(page, account);
        await page.reload();
        await page.getByTestId("sidebar-account-summary").click();
        await page.getByRole("menuitem", { name: "Log out" }).click();

        await expect(page.getByRole("button", { name: /^Account menu for/ })).toHaveCount(0);
        await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
        await page.goto("/history");
        await expect(page.getByTestId("login-page")).toBeVisible();
    });

    test("changes the display name", async ({ page, account }) => {
        await signIn(page, account);
        await page.getByRole("link", { name: "Settings" }).click();
        await page.getByLabel("Display name").fill("Test Reviewer");
        await page.getByRole("button", { name: "Save" }).click();

        await expect(page.getByRole("status")).toHaveText("Saved.");
        await expect(page.getByTestId("sidebar-account-summary")).toContainText("Test Reviewer");
    });
});
