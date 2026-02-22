import { test, expect } from "@playwright/test";
import { mockAllRoutes } from "./helpers";

test.describe("Claims page", () => {
  test.beforeEach(async ({ page }) => {
    await mockAllRoutes(page);
    await page.goto("/claims");
  });

  test("renders the page header", async ({ page }) => {
    await expect(page.getByText(/Claims Management/i)).toBeVisible();
  });

  test("renders claim rows with claim numbers", async ({ page }) => {
    await expect(page.getByText("CLM-0001")).toBeVisible({ timeout: 8000 });
    await expect(page.getByText("CLM-0002")).toBeVisible();
    await expect(page.getByText("CLM-0003")).toBeVisible();
  });

  test("shows patient MRNs in claim rows (patient column shows mrn not name)", async ({ page }) => {
    // Claims table renders claim.patient_id ?? claim.patient_mrn, not full name
    await expect(page.getByText("MRN-001")).toBeVisible({ timeout: 8000 });
    await expect(page.getByText("MRN-002")).toBeVisible();
  });

  test("shows payer names in table", async ({ page }) => {
    await expect(page.getByText(/blue cross/i)).toBeVisible({ timeout: 8000 });
    await expect(page.getByText(/medicare/i)).toBeVisible();
    await expect(page.getByText(/aetna/i)).toBeVisible();
  });

  test("shows paid / pending / denied status badges in table rows", async ({ page }) => {
    // STATUS_CONFIG maps statuses → badge classes: badge-success / badge-warning / badge-danger
    // Target CSS classes to avoid matching hidden <option> elements in the select
    await expect(page.locator(".badge-success").first()).toBeVisible({ timeout: 8000 });
    await expect(page.locator(".badge-warning").first()).toBeVisible();
    await expect(page.locator(".badge-danger").first()).toBeVisible();
  });

  test("status filter is a select dropdown", async ({ page }) => {
    // Claims uses <select> not buttons for status filtering
    await expect(page.locator("select")).toBeVisible();
    const options = page.locator("select option");
    await expect(options.filter({ hasText: /all status/i })).toBeAttached();
  });

  test("search input is present", async ({ page }) => {
    await expect(page.getByPlaceholder(/search claim/i)).toBeVisible();
  });

  test("New Claim button is present", async ({ page }) => {
    await expect(page.getByRole("button", { name: /new claim/i })).toBeVisible();
  });

  test("total count appears in header subtitle", async ({ page }) => {
    // Header shows '{total} total claims · real-time billing intelligence'
    await expect(page.getByText(/total claims/i)).toBeVisible({ timeout: 8000 });
  });
});
