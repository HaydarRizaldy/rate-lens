import { expect, test, type Page } from "@playwright/test";

/** The demo picker is enabled only after React has hydrated, so it doubles as a "page is interactive" signal. */
async function open(page: Page) {
  await page.goto("/");
  await expect(page.getByLabel("Try an example (synthetic data)")).toBeEnabled();
}

test("demo creator gives a verdict, numbers and a recommendation", async ({ page }) => {
  await open(page);
  await page.getByLabel("Try an example (synthetic data)").selectOption("demo-02");
  await expect(page.locator(".lens").first()).toContainText("Overpriced");
  await expect(page.getByRole("heading", { name: "Counteroffer" })).toBeVisible();
  await page.getByRole("button", { name: "ID" }).click();
  await expect(page.locator(".reco")).toContainText("terima kasih");
  await expect(page.getByText(/Posts used:/)).toBeVisible();
});

test("quick mode works without a CSV", async ({ page }) => {
  await open(page);
  await page.getByLabel("Quoted rate (IDR)").fill("9.000.000");
  await page.getByLabel("Followers").fill("250000");
  await page.getByRole("button", { name: "Quick numbers" }).click();
  await page.getByLabel("Median views").fill("450000");
  await page.getByLabel("Target cost per 1,000 views (IDR)").fill("20000");
  await expect(page.locator(".lens").first()).toContainText("Fair");
  await expect(page.getByText(/Low: quick mode/)).toBeVisible();
  await expect(page.getByText(/^Accept\./)).toBeVisible();
});

test("bad CSV rows are explained instead of crashing", async ({ page }) => {
  await open(page);
  await page.getByLabel("Quoted rate (IDR)").fill("9000000");
  await page.getByLabel("Followers").fill("250000");
  await page.getByLabel("Paste CSV rows").fill("post_date,views\nyesterday,-5");
  await expect(page.locator(".errors")).toContainText("Row 1");
});
