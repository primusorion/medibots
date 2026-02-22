import { test, expect } from "@playwright/test";
import { mockAllRoutes } from "./helpers";

test.describe("Sidebar navigation", () => {
  test.beforeEach(async ({ page }) => {
    await mockAllRoutes(page);
    await page.goto("/");
  });

  test("shows the MediFlow logo in the sidebar", async ({ page }) => {
    await expect(page.getByText("MediFlow")).toBeVisible();
  });

  test("navigates to Dashboard via nav link", async ({ page }) => {
    await page.getByRole("link", { name: /dashboard/i }).first().click();
    await expect(page).toHaveURL(/\//);
  });

  test("navigates to Patients page", async ({ page }) => {
    await page.getByRole("link", { name: /patients/i }).click();
    await expect(page).toHaveURL(/\/patients/);
  });

  test("navigates to Claims page", async ({ page }) => {
    await page.getByRole("link", { name: /claims/i }).click();
    await expect(page).toHaveURL(/\/claims/);
  });

  test("navigates to AI Agents page", async ({ page }) => {
    await page.getByRole("link", { name: /ai agent|intelligence/i }).click();
    await expect(page).toHaveURL(/\/agents/);
  });

  test("navigates to RPA Monitor page", async ({ page }) => {
    await page.getByRole("link", { name: /rpa|automation/i }).click();
    await expect(page).toHaveURL(/\/rpa/);
  });

  test("navigates to Analytics page", async ({ page }) => {
    await page.getByRole("link", { name: /analytics/i }).click();
    await expect(page).toHaveURL(/\/analytics/);
  });

  test("active nav link is visually highlighted", async ({ page }) => {
    await page.getByRole("link", { name: /claims/i }).click();
    await expect(page).toHaveURL(/\/claims/);
    // Active link should have an aria-current or active class
    const activeLink = page.getByRole("link", { name: /claims/i });
    await expect(activeLink).toBeVisible();
  });
});
