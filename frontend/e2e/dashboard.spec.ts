import { test, expect } from "@playwright/test";
import { mockAllRoutes } from "./helpers";

test.describe("Dashboard page", () => {
  test.beforeEach(async ({ page }) => {
    await mockAllRoutes(page);
    await page.goto("/");
  });

  test("renders without crashing", async ({ page }) => {
    await expect(page.locator("body")).toBeVisible();
    await expect(page.getByText(/something went wrong/i)).not.toBeVisible();
  });

  test("page title / header is visible", async ({ page }) => {
    // Actual header text is 'Revenue Control Center'
    await expect(
      page.getByText(/revenue control center/i).first()
    ).toBeVisible();
  });

  test("shows stat card labels from API data", async ({ page }) => {
    // StatCard labels are static text rendered regardless of loading
    await expect(page.getByText(/collection rate/i)).toBeVisible({ timeout: 8000 });
    await expect(page.getByText(/denial rate/i)).toBeVisible();
    await expect(page.getByText(/total revenue/i)).toBeVisible();
  });

  test("shows collection rate value from mock API", async ({ page }) => {
    // collection_rate: 94.2 → rendered as '94.2%'
    await expect(page.getByText(/94\.2%/)).toBeVisible({ timeout: 8000 });
  });

  test("shows denial rate value from mock API", async ({ page }) => {
    // denial_rate: 4.8 → rendered as '4.8%'
    await expect(page.getByText(/4\.8%/)).toBeVisible({ timeout: 8000 });
  });

  test("shows automation / AI stat strip", async ({ page }) => {
    await expect(
      page.getByText(/denials prevented|coding accuracy|automation rate/i).first()
    ).toBeVisible({ timeout: 8000 });
  });

  test("LIVE badge is visible in header", async ({ page }) => {
    await expect(page.getByText(/live/i).first()).toBeVisible();
  });
});
