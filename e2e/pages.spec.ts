import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** What every page must be: readable by everyone, no wider than the screen, and without errors. */
async function isSound(page: Page, errors: string[]) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(", ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  expect(errors).toEqual([]);
}

let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
});

test("the catalog shows the topics and says there are no courses yet", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Patria Learn");
  await expect(page.getByRole("heading", { level: 1, name: "Catalog" })).toBeVisible();
  await expect(page.locator('[data-page="catalog"]')).toContainText(/Frontend\s*Backend\s*Mobile\s*Design\s*English\s*Other/);
  await expect(page.getByRole("heading", { name: "No courses yet" })).toBeVisible();
  await isSound(page, errors);
});

test("the kit page shows every part in both modes", async ({ page }) => {
  await page.goto("/kit");
  await expect(page).toHaveTitle("Kit · Patria Learn");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  for (const mode of [".light", ".dark"]) {
    await expect(page.locator(`#button ${mode}`).getByRole("button").first()).toBeVisible();
  }
  await isSound(page, errors);
});

test("a wrong address says so and leads back", async ({ page }) => {
  const answer = await page.goto("/courses/nothing-here");
  expect(answer?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This page doesn't exist" })).toBeVisible();
  await isSound(page, errors.filter((error) => !error.includes("404")));
  await page.getByRole("link", { name: "Go to the catalog" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Catalog" })).toBeVisible();
});

test("the page uses the colors of the device", async ({ page }, { project }) => {
  await page.goto("/");
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(background).toBe(project.name === "dark" ? "rgb(20, 24, 43)" : "rgb(246, 247, 251)");
});

test("the health page says which version runs and that everything works", async ({ request }) => {
  const answer = await request.get("/api/health");
  expect(answer.status()).toBe(200);
  expect(await answer.json()).toEqual({ ok: true, version: process.env.SITE_VERSION ?? "dev", database: true, images: true });
});
