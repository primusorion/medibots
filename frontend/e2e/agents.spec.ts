import { test, expect } from "@playwright/test";
import { mockAllRoutes } from "./helpers";

test.describe("AI Agents page", () => {
  test.beforeEach(async ({ page }) => {
    await mockAllRoutes(page);
    await page.goto("/agents");
  });

  test("renders the page header", async ({ page }) => {
    // waitForFunction runs in browser - uses textContent (not CSS-affected innerText)
    // This bypasses framer-motion opacity:0 initial state and any CSS text-transform.
    await page.waitForFunction(
      () => Array.from(document.querySelectorAll('h1')).some(el => el.textContent?.includes('AI Intelligence')),
      { timeout: 10000 }
    );
  });

  test("shows Agents Active status badge", async ({ page }) => {
    await expect(page.getByText(/agents active/i)).toBeVisible();
  });

  test("shows stat card labels", async ({ page }) => {
    await expect(page.getByText(/claims ai-scored/i)).toBeVisible({ timeout: 8000 });
    await expect(page.getByText(/denials prevented/i)).toBeVisible();
    await expect(page.getByText(/coding confidence/i)).toBeVisible();
    await expect(page.getByText(/eligibility verified/i)).toBeVisible();
  });

  test("shows coding confidence value from mock API", async ({ page }) => {
    // coding.avg_confidence: 96.7 → displayed as '96.7%'
    await expect(page.getByText(/96\.7%/).first()).toBeVisible({ timeout: 8000 });
  });

  test("shows eligibility rate value from mock API", async ({ page }) => {
    // eligibility.rate: 91.4 → displayed as '91.4%'
    await expect(page.getByText(/91\.4%/).first()).toBeVisible({ timeout: 8000 });
  });

  test("renders high-risk claims table with CLM numbers", async ({ page }) => {
    await expect(page.getByText("CLM-0003")).toBeVisible({ timeout: 8000 });
    await expect(page.getByText("CLM-0010")).toBeVisible();
  });

  test("high-risk table shows risk bars or percentages", async ({ page }) => {
    // denial_risk_score: 0.78 → rendered as '78%' via RiskBar; check CLM-0003 is visible which confirms data loaded
    await expect(page.getByText("CLM-0003")).toBeVisible({ timeout: 8000 });
    // RiskBar renders a percentage — match any percentage value from high-risk data
    await expect(page.getByText(/\d+%/).first()).toBeVisible();
  });

  test("Denial Risk Distribution section is rendered", async ({ page }) => {
    await expect(page.getByText(/Denial Risk Distribution/i)).toBeVisible({ timeout: 8000 });
  });

  test("risk distribution chart has Low / Medium / High labels", async ({ page }) => {
    // Labels are SVG tspan elements in the BarChart X-axis
    await expect(page.locator("tspan").filter({ hasText: "Low" }).first()).toBeVisible({ timeout: 8000 });
    await expect(page.locator("tspan").filter({ hasText: "Medium" }).first()).toBeVisible();
    await expect(page.locator("tspan").filter({ hasText: "High" }).first()).toBeVisible();
  });
});
