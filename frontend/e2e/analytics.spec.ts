import { test, expect } from "@playwright/test";
import { mockAllRoutes } from "./helpers";

test.describe("Analytics page", () => {
  test.beforeEach(async ({ page }) => {
    await mockAllRoutes(page);
    await page.goto("/analytics");
  });

  test("renders the page header", async ({ page }) => {
    await expect(
      page.getByText(/analytics|financial|performance/i).first()
    ).toBeVisible();
  });

  test("day selector buttons are rendered", async ({ page }) => {
    // 7d / 30d / 90d selector
    await expect(
      page.getByRole("button", { name: /7d|30d|90d|7 day|30 day|90 day/i }).first()
    ).toBeVisible();
  });

  test("switching to 7-day range triggers new data fetch", async ({ page }) => {
    const [request] = await Promise.all([
      page.waitForRequest((req) => req.url().includes("revenue-trend") && req.url().includes("days=7")),
      page.getByRole("button", { name: /7d|7 day/i }).click(),
    ]);
    expect(request.url()).toContain("days=7");
  });

  test("switching to 90-day range triggers new data fetch", async ({ page }) => {
    const [request] = await Promise.all([
      page.waitForRequest((req) => req.url().includes("revenue-trend") && req.url().includes("days=90")),
      page.getByRole("button", { name: /90d|90 day/i }).click(),
    ]);
    expect(request.url()).toContain("days=90");
  });

  test("revenue trend chart section is present", async ({ page }) => {
    await expect(
      page.getByText(/revenue.*trend|revenue/i).first()
    ).toBeVisible();
  });

  test("payer performance section is present", async ({ page }) => {
    await expect(
      page.getByText(/payer.*performance|payer/i).first()
    ).toBeVisible();
  });

  test("denial analysis section is present", async ({ page }) => {
    await expect(
      page.getByText(/denial.*analysis|denial/i).first()
    ).toBeVisible();
  });

  test("AR aging section is present", async ({ page }) => {
    await expect(
      page.getByText(/ar aging|accounts receivable|aging/i).first()
    ).toBeVisible();
  });

  test("payer names appear as chart ticks (first word only)", async ({ page }) => {
    // tickFormatter: payer_name.split(" ")[0] -> "Blue", "UnitedHealthcare", "Aetna", "Medicare"
    await expect(page.locator("text=UnitedHealthcare")).toBeVisible({ timeout: 8000 });
    await expect(page.locator("text=Aetna")).toBeVisible();
  });

  test("denial reasons appear in chart legend", async ({ page }) => {
    // top_denial_codes with reason field, shown in PieChart Legend
    await expect(
      page.getByText(/medical necessity|prior auth|coding error/i).first()
    ).toBeVisible({ timeout: 8000 });
  });
});
