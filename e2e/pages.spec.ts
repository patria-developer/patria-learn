import { expect, test } from "@playwright/test";
import { courseId, isSound, watchErrors } from "./helpers";

const errors = watchErrors();

test("the catalog shows the topics and the newest courses", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Patria Learn");
  await expect(page.getByRole("heading", { level: 1, name: "Catalog" })).toBeVisible();
  // Hidden topics have no place in the filter.
  await expect(page.getByRole("navigation", { name: "Topics" }).getByRole("link")).toHaveText([/^All topics/, /^Frontend/, /^Backend/, /^Mobile/, /^Design/, /^English/, /^Bahasa Indonesia/, /^Other/]);
  await expect(page.getByRole("searchbox", { name: "Search courses and lessons" })).toBeVisible();
  // Four of each topic at most, the one course of a hidden topic, and the number of each topic in the row above them.
  await expect(page.locator("article:visible")).toHaveCount(21);
  await expect(page.getByRole("navigation", { name: "Topics" }).getByRole("link").first()).toHaveText("All topics30");
  await isSound(page, errors);
});

test("a course page and a lesson page are sound", async ({ page }, { project }) => {
  await page.goto(`/courses/${courseId("Intro to Git")}-intro-to-git`);
  await expect(page.locator('[data-page="course"]')).toBeVisible();
  await isSound(page, errors);
  await page.getByRole("link", { name: "Start reading" }).click();
  await expect(page.locator('[data-page="lesson"]')).toBeVisible();
  // On a phone the list of lessons is folded away.
  const list = page.getByRole("navigation", { name: "Lessons" });
  if (project.name === "phone") {
    await expect(list).toBeHidden();
    await page.getByRole("button", { name: /^Lesson 1 of 5/ }).click();
  }
  await expect(list.locator('[aria-current="page"]')).toContainText("What Git is");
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

test("the page is light, or dark for someone who chose that", async ({ page }, { project }) => {
  await page.goto("/");
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(background).toBe(project.name === "dark" ? "rgb(20, 24, 43)" : "rgb(255, 255, 255)");
});

test("the health page says which version runs and that everything works", async ({ request }) => {
  const answer = await request.get("/api/health");
  expect(answer.status()).toBe(200);
  expect(await answer.json()).toEqual({ ok: true, version: process.env.SITE_VERSION ?? "dev", database: true, images: true });
});

test("the first Tab offers to skip the header, and the focus follows", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  // The catalog has a second one, to get past the filters.
  const skip = page.getByRole("link", { name: "Skip to the content" }).first();
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
});

test("a page loads only the scripts it needs", async ({ page }) => {
  const sizes: Promise<number>[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") sizes.push(response.body().then((body) => body.length));
  });
  await page.goto("/", { waitUntil: "networkidle" });
  const total = (await Promise.all(sizes)).reduce((sum, size) => sum + size, 0);
  // About 520 kB, unpacked, when each part is imported from its own file. All parts together make it 785 kB.
  expect(total).toBeGreaterThan(100_000);
  expect(total).toBeLessThan(620_000);
});

test("a confirm dialog stays open and says so when it fails", async ({ page }) => {
  await page.goto("/kit");
  await page.locator("#confirm-dialog .light").getByRole("button", { name: "One that fails" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(dialog.getByRole("alert")).toContainText("That didn't work");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  const button = page.locator("#confirm-dialog .light").getByRole("button", { name: "One that fails" });
  await expect(button).toBeFocused();
  // The next time it starts without the old error.
  await button.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
});

test("a menu item can ask for confirmation, and the focus comes back to the menu", async ({ page }) => {
  await page.goto("/kit");
  const menu = page.locator("#confirm-dialog .light").getByRole("button", { name: "Lesson options" });
  await menu.click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete this lesson?" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(menu).toBeFocused();
});

test("a link that takes long shows a bar until its page is there", async ({ page }) => {
  await page.goto("/kit");
  let answer = () => {};
  const held = new Promise<void>((done) => (answer = done));
  await page.route((url) => url.searchParams.has("_rsc"), async (route) => {
    await held;
    await route.continue();
  });
  await page.locator("header").first().getByRole("link").first().click();
  await expect(page.locator("[data-link-pending]")).toBeVisible();
  answer();
  await expect(page.locator('[data-page="catalog"]')).toBeVisible();
  await expect(page.locator("[data-link-pending]")).toHaveCount(0);
});

test("on a phone the list of lessons starts folded", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/kit");
  const layout = page.locator("#sidebar-layout .light");
  const lessons = layout.locator("li").getByRole("link");
  await expect(lessons).toHaveCount(0);
  await layout.getByRole("button", { name: /^Lesson 2 of 4/ }).click();
  await expect(lessons).not.toHaveCount(0);
});

test("the kit page fits the narrowest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/kit");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  // Each preview sits in a box that cuts off what doesn't fit, so look inside the boxes too.
  const cut = await page.locator("section[id]").evaluateAll((sections) =>
    sections.filter((section) => [...section.querySelectorAll(".light, .dark")].some((box) => box.scrollWidth > box.clientWidth)).map(({ id }) => id),
  );
  expect(cut).toEqual([]);
});

test("in high contrast mode the focus and the chosen option can be seen", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ forcedColors: "active", baseURL });
  await page.goto("/kit");
  const input = page.locator("#input .light").getByRole("textbox").first();
  await input.focus();
  expect(await input.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe("solid");
  // This mode takes every background color away, so the dot has to be a border.
  const dot = page.locator('#radio-group .light [role="radio"][aria-checked="true"] > *').first();
  expect(await dot.evaluate((element) => getComputedStyle(element).borderTopWidth)).toBe("4px");
  await page.close();
});

test("on a phone everything to tap is big enough, and a long title leaves room for the lesson", async ({ page }, { project }) => {
  test.skip(project.name !== "phone", "only where people tap");
  const low = (links: string) => page.locator(links).evaluateAll((all) => all.filter((link) => link.checkVisibility() && Math.round(link.getBoundingClientRect().height) < 44).map((link) => link.textContent));
  await page.goto("/");
  expect(await low('[data-page="catalog"] summary, nav[aria-label="Topics"] a, footer a')).toEqual([]);
  // The lists of level and order, once they are open.
  for (const filter of ["Levels", "Order"]) {
    await page.locator("details").filter({ has: page.locator(`nav[aria-label="${filter}"]`) }).locator("summary").click();
    await expect(page.getByRole("navigation", { name: filter })).toBeVisible();
    expect(await low(`nav[aria-label="${filter}"] a`)).toEqual([]);
    await page.keyboard.press("Escape");
  }
  await page.goto("/?page=2");
  expect(await low('nav[aria-label="Pages"] a')).toEqual([]);
  // Below 16 px, Safari on an iPhone zooms in on the field.
  await expect(page.getByRole("searchbox")).toHaveCSS("font-size", "17px");

  await page.goto(`/courses/${courseId("Intro to Git")}`);
  expect(await low('nav li a, main a[href*="/courses/"]:has(svg)')).toEqual([]);
  await page.getByRole("link", { name: "Start reading" }).click();
  await page.getByRole("button", { name: /^Lesson 1 of 5/ }).click();
  await expect(page.getByRole("navigation", { name: "Lessons" })).toBeVisible();
  expect(await low('button, nav[aria-label="Lessons"] li a, nav[aria-label="Previous and next lesson"] a')).toEqual([]);

  await page.goto("/?q=pneumono");
  await page.locator("article h3 a").click();
  await page.getByRole("link", { name: "Start reading" }).click();
  await expect(page.locator('[data-page="lesson"]')).toBeVisible();
  expect((await page.getByRole("navigation", { name: "Breadcrumb" }).boundingBox())!.height).toBeLessThan(80);
});
