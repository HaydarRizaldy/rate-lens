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

test("market range and settings open without covering each other", async ({ page }) => {
  await open(page);
  await page.locator("summary", { hasText: "Market range" }).click();
  // Before the fix, the open card's fields spilled over Settings and blocked this click.
  await page.locator("summary", { hasText: "Settings" }).click({ timeout: 3000 });
  await expect(page.getByLabel("Lowest CPM (IDR)")).toBeVisible();
  await expect(page.getByLabel("Branded factor (1 = off)")).toBeVisible();
  const [market, settings] = await page.locator("details").evaluateAll((ds) => ds.map((d) => d.getBoundingClientRect()));
  expect(settings.top).toBeGreaterThanOrEqual(market.bottom);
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

test("deliverable list follows the platform, with Other for free text", async ({ page }) => {
  await open(page);
  const deliverable = page.getByLabel("Deliverable");
  await expect(deliverable).toHaveValue("video");
  await page.getByLabel("Platform").selectOption("youtube");
  await expect(deliverable).toHaveValue("integration");
  await deliverable.selectOption("__other");
  await page.getByLabel("Describe the deliverable").fill("live session");
  await page.getByLabel("Quoted rate (IDR)").fill("9000000");
  await page.getByLabel("Followers").fill("250000");
  await page.getByRole("button", { name: "Quick numbers" }).click();
  await page.getByLabel("Median views").fill("100000");
  await page.getByLabel("Target cost per 1,000 views (IDR)").fill("20000");
  await expect(page.locator(".stat").first()).toContainText("live session");
});

test("interface switches to Bahasa Indonesia and remembers it", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Bahasa Indonesia" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "id");
  await expect(page.getByLabel("Coba contoh (data sintetis)")).toBeVisible();
  await page.getByLabel("Coba contoh (data sintetis)").selectOption("demo-02");
  await expect(page.locator(".lens").first()).toContainText("Kemahalan");
  await expect(page.getByRole("heading", { name: "Tawaran balik" })).toBeVisible();
  await expect(page.locator(".reco")).toContainText("terima kasih");
  await page.reload();
  await expect(page.getByLabel("Coba contoh (data sintetis)")).toBeEnabled();
});

test("theme switch overrides the system theme and is remembered", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page);
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await bg();
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await bg()).not.toBe(light);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Match system theme" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  expect(await bg()).toBe(light);
});

test("production headers: nothing is blocked by the Content-Security-Policy", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") violations.push(m.text());
  });
  const res = await page.goto("/");
  expect(res?.headers()["content-security-policy"]).toContain("default-src 'self'");
  await page.evaluate(() => {
    document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP: ${e.violatedDirective} ${e.blockedURI}`));
  });
  await expect(page.getByLabel("Try an example (synthetic data)")).toBeEnabled();
  await page.getByLabel("Try an example (synthetic data)").selectOption("demo-02");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await page.getByRole("button", { name: "Bahasa Indonesia" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(violations).toEqual([]);
});

test("unknown paths show the 404 page", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("link", { name: "Go to RateLens" })).toBeVisible();
});

test("the form survives a reload, and Clear form empties it", async ({ page }) => {
  await open(page);
  await page.getByLabel("Quoted rate (IDR)").fill("7500000");
  await page.waitForTimeout(100);
  await page.reload();
  await expect(page.getByLabel("Quoted rate (IDR)")).toHaveValue("7500000");
  await page.getByRole("button", { name: "Clear form" }).click();
  await expect(page.getByLabel("Quoted rate (IDR)")).toHaveValue("");
  await page.reload();
  await expect(page.getByLabel("Try an example (synthetic data)")).toBeEnabled();
  await expect(page.getByLabel("Quoted rate (IDR)")).toHaveValue("");
});

test("a copied link reopens the same check", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "clipboard permissions are Chromium-only in Playwright");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page);
  await page.getByLabel("Try an example (synthetic data)").selectOption("demo-02");
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toMatch(/#c1\./);

  const other = await context.newPage();
  await other.goto(url);
  await expect(other.locator(".lens").first()).toContainText("Overpriced");
  await expect(other.getByText(/Opened from a shared link/)).toBeVisible();
  await expect(other.getByLabel("Quoted rate (IDR)")).toHaveValue("45000000");
  expect(new URL(other.url()).hash).toBe("");
});

test("a Fair quote above the suggested rate gets advice, not a counteroffer", async ({ page }) => {
  await open(page);
  await page.getByLabel("Try an example (synthetic data)").selectOption("demo-05");
  await expect(page.locator(".lens").first()).toContainText("Fair");
  await expect(page.getByRole("heading", { name: "Recommendation" })).toBeVisible();
  await expect(page.locator(".reco")).toContainText("fine to accept");
  await expect(page.getByRole("button", { name: "Copy message" })).toHaveCount(0);
});

test("past deals rate Lens 2 and can re-include a flagged deal", async ({ page }) => {
  await open(page);
  await page.getByLabel("Try an example (synthetic data)").selectOption("demo-01");
  const lens2 = page.locator(".lens").nth(1);
  await expect(lens2).toContainText("Fair");
  await expect(lens2).toContainText("within own history");
  await expect(page.getByRole("heading", { name: "Past deals (Lens 2)" })).toBeVisible();
  await expect(page.getByText(/1 other creator was left out/)).toBeVisible();
  await page.getByRole("checkbox", { name: "use anyway" }).check();
  await expect(page.getByRole("checkbox", { name: "use anyway" })).toBeChecked();
});

test("the shortlist ranks the demo and exports a CSV", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Shortlist" }).click();
  await page.getByRole("button", { name: "Load the demo shortlist" }).click();
  await expect(page.getByRole("heading", { name: "Shortlist: 10 creators" })).toBeVisible();
  await expect(page.locator(".shortlist-table tbody tr")).toHaveCount(10);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^ratelens-shortlist-\d{4}-\d{2}-\d{2}\.csv$/);
  // Switching back keeps the single check as it was.
  await page.getByRole("button", { name: "Single check" }).click();
  await expect(page.getByLabel("Try an example (synthetic data)")).toBeVisible();
});

test("the shortlist shows a calibration check, labelled as synthetic on the demo", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Shortlist" }).click();
  await page.getByRole("button", { name: "Load the demo shortlist" }).click();
  await expect(page.getByRole("heading", { name: "Calibration check" })).toBeVisible();
  await expect(page.getByText(/This is the synthetic demo/)).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "All platforms" })).toBeVisible();
});

test("the methodology page loads from the footer link", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  await open(page);
  await page.getByRole("link", { name: "How it works" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "How RateLens works" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "7. Calibration check" })).toBeVisible();
  expect(problems).toEqual([]);
});

test("weak-case pricing lowers the suggested rate, and normal posts get a warning", async ({ page }) => {
  await open(page);
  await page.getByLabel("Try an example (synthetic data)").selectOption("demo-02");
  await expect(page.getByText(/This estimate uses posts that aren't marked as sponsored/)).toBeVisible();
  const suggested = page.locator(".stat.tint-blue");
  const typical = await suggested.locator(".v").innerText();
  await page.locator("summary", { hasText: "Settings" }).click();
  await page.getByLabel("Base the suggested rate on").selectOption("weak");
  await expect(suggested).toContainText("weak case", { ignoreCase: true });
  expect(await suggested.locator(".v").innerText()).not.toBe(typical);
  await expect(page.locator(".reco")).toContainText("Your quieter recent posts");
  // Demo 6 has enough sponsored posts, so nothing needs a warning.
  await page.getByLabel("Try an example (synthetic data)").selectOption("demo-06");
  await expect(page.getByText(/aren't marked as sponsored/)).toHaveCount(0);
});

test("a 5,000-row posts file ranks 250 creators quickly", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Shortlist" }).click();
  const ids = Array.from({ length: 250 }, (_, i) => `cr-${String(i + 1).padStart(3, "0")}`);
  const quotes = ["creator_id,platform,followers,deliverable,rate_idr", ...ids.map((id, i) => `${id},tiktok,${20_000 + i * 1000},video,${1_000_000 + i * 50_000}`)];
  const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const posts = ["creator_id,post_date,views,likes,comments,shares,is_pinned,is_sponsored"];
  ids.forEach((id, i) => {
    for (let k = 0; k < 20; k++) posts.push(`${id},${day(10 + k * 2)},${50_000 + ((i * 7919 + k * 104_729) % 90_000)},1000,20,10,false,false`);
  });
  expect(posts).toHaveLength(5001);
  const files = page.locator('.shortlist input[type="file"]');
  const csv = (name: string, rows: string[]) => ({ name, mimeType: "text/csv", buffer: Buffer.from(rows.join("\n")) });
  await files.nth(0).setInputFiles(csv("quotes.csv", quotes));
  const start = Date.now();
  await files.nth(1).setInputFiles(csv("posts.csv", posts));
  await expect(page.locator(".shortlist-table tbody tr")).toHaveCount(250);
  const ms = Date.now() - start;
  console.log(`5,000 rows: ${ms} ms`);
  expect(ms).toBeLessThan(5000); // generous: CI machines are slow
});

test("the methodology page follows the Indonesian interface and has the same sections", async ({ page }) => {
  await page.goto("/methodology");
  const ids = () => page.locator("main section").evaluateAll((els) => els.map((e) => `${e.id}:${e.querySelectorAll("li, tr").length}`));
  const english = await ids();
  await open(page);
  await page.getByRole("button", { name: "Bahasa Indonesia" }).click();
  await page.getByRole("link", { name: "Cara kerjanya" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cara kerja RateLens" })).toBeVisible();
  expect(await ids()).toEqual(english);
  await page.getByRole("link", { name: "7. Cek kalibrasi" }).click();
  await expect(page).toHaveURL(/#calibration$/);
});

test("methodology sections scroll smoothly, and the To top button appears after scrolling", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/methodology");
  const top = page.getByRole("link", { name: "To top" });
  await expect(top).not.toBeInViewport();
  await page.getByRole("link", { name: "7. Calibration check" }).click();
  const early = await page.evaluate(() => scrollY);
  await expect(page.locator("#calibration")).toBeInViewport();
  await expect(top).toBeInViewport();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(early); // still moving after the click, so not a jump
  await expect.poll(() => page.locator("#calibration").evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBe(16);
  await top.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
});
