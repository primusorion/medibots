import { test, expect } from "@playwright/test";
import { mockAllRoutes } from "./helpers";

test.describe("RPA Monitor page", () => {
  test.beforeEach(async ({ page }) => {
    await mockAllRoutes(page);
    await page.goto("/rpa");
  });

  test("renders the page header", async ({ page }) => {
    await expect(page.getByRole("heading", { name: /RPA Monitor/i })).toBeVisible();
  });

  test("shows engine running status badge", async ({ page }) => {
    // engine_running: true → shows 'Engine Running' badge
    await expect(page.getByText(/engine running/i)).toBeVisible({ timeout: 8000 });
  });

  test("shows engine stat card labels", async ({ page }) => {
    // waitForFunction runs in browser, using textContent (unaffected by CSS text-transform)
    // All 4 stat cards (Workers / Queue Size / Running Tasks / Registered Bots) are always rendered.
    await page.waitForFunction(
      () => {
        const body = document.body.textContent ?? '';
        return body.includes('Running Tasks') && body.includes('Queue Size') && body.includes('Registered Bots');
      },
      { timeout: 10000 }
    );
  });

  test("shows engine stat values from mock API", async ({ page }) => {
    // workers: 4, queue_size: 12, running_tasks: 8, registered_bots: 4 items
    await expect(page.getByText("4").first()).toBeVisible({ timeout: 8000 });
    await expect(page.getByText("12").first()).toBeVisible();
    await expect(page.getByText("8").first()).toBeVisible();
  });

  test("Task Distribution section is rendered", async ({ page }) => {
    await expect(page.getByText(/Task Distribution/i)).toBeVisible({ timeout: 8000 });
  });

  test("Bot Status Overview section is rendered", async ({ page }) => {
    await expect(page.getByText(/Bot Status Overview/i)).toBeVisible({ timeout: 8000 });
  });

  test("Live Task Feed table is rendered", async ({ page }) => {
    await expect(page.getByText(/Live Task Feed/i)).toBeVisible({ timeout: 8000 });
  });

  test("status badges appear in bot status section", async ({ page }) => {
    // by_status includes 'completed', 'running' → rendered as 'Completed', 'Running'
    await expect(page.getByText("Completed").first()).toBeVisible({ timeout: 8000 });
    await expect(page.getByText("Running").first()).toBeVisible();
  });
});
