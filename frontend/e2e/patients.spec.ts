import { test, expect } from "@playwright/test";
import { mockAllRoutes, MOCK_PATIENTS } from "./helpers";

test.describe("Patients page", () => {
  test.beforeEach(async ({ page }) => {
    await mockAllRoutes(page);
    await page.goto("/patients");
  });

  test("renders the page header", async ({ page }) => {
    await expect(page.getByText(/patient|patients/i).first()).toBeVisible();
  });

  test("renders patient cards from API data", async ({ page }) => {
    await expect(page.getByText("Alice Johnson")).toBeVisible();
    await expect(page.getByText("Bob Williams")).toBeVisible();
    await expect(page.getByText("Carol Smith")).toBeVisible();
  });

  test("displays MRN identifiers", async ({ page }) => {
    await expect(page.getByText("MRN-001")).toBeVisible();
  });

  test("shows triage level badges", async ({ page }) => {
    // Triage levels: high, moderate, low
    await expect(
      page.getByText(/high|moderate|low/i).first()
    ).toBeVisible();
  });

  test("symptom chips appear inside patient drawer", async ({ page }) => {
    // Symptoms are shown in the drawer, not on the list cards — open Alice's drawer first
    await page.getByText("Alice Johnson").click();
    await expect(page.getByText(/chest pain|fatigue/i).first()).toBeVisible({ timeout: 8000 });
  });

  test("search input is present", async ({ page }) => {
    await expect(
      page.getByPlaceholder(/search/i).or(page.locator("input[type='search'], input[type='text']").first())
    ).toBeVisible();
  });

  test("clicking a patient card / row opens a drawer or detail view", async ({ page }) => {
    await page.getByText("Alice Johnson").click();
    // Drawer or detail panel should appear
    await expect(
      page.getByText(/MRN-001|date of birth|insurance|analyze symptom/i).first()
    ).toBeVisible({ timeout: 5000 });
  });

  test("Analyze Symptoms button is reachable", async ({ page }) => {
    await page.getByText("Alice Johnson").click();
    await expect(
      page.getByRole("button", { name: /analyze|symptom/i }).or(page.getByText(/analyze symptom/i)).first()
    ).toBeVisible({ timeout: 5000 });
  });
});
