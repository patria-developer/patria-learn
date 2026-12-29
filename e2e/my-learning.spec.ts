/** A member saves courses, marks lessons as finished, and finds both again. It signs people in and changes a course, so it runs in a throwaway stack only. */
import { expect, test, type Page } from "@playwright/test";
import { courseId, giveRole, inTestStack, isSound, openAccountMenu, run, showIn, signInAsNew, watchErrors } from "./helpers";

// MAY_CHANGE is for another copy of the site that may be thrown away, with sample-data.sql in it.
test.skip(!inTestStack && !process.env.MAY_CHANGE, "signs people in and changes a course");
const errors = watchErrors();
/** Everyone in here is new, so no other test looks at them. */
const someone = () => `Learns ${Math.random().toString(36).slice(2, 8)}`;
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const save = (page: Page) => page.getByRole("button", { name: "Save course" });
const remove = (page: Page) => page.getByRole("button", { name: "Remove from My learning" });
const saved = (page: Page) => page.getByRole("list", { name: "Saved courses" }).getByRole("listitem");
const mark = (page: Page) => page.getByRole("button", { name: "Mark as finished" });
const unmark = (page: Page) => page.getByRole("button", { name: "Mark as not finished" });
const names = (page: Page) => saved(page).getByRole("heading").allTextContents();
const grid = "Responsive layouts with CSS Grid";
const figma = "Figma auto layout";

test("a visitor reads as before: no button to save, no link, and no question", async ({ page }) => {
  await page.goto(`/courses/${courseId(grid)}`);
  await expect(title(page, grid)).toBeVisible();
  await expect(page.getByRole("link", { name: "Start reading" })).toBeVisible();
  await expect(save(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "My learning" })).toHaveCount(0);
  await page.getByRole("link", { name: "Start reading" }).click();
  await expect(page.getByRole("navigation", { name: "Previous and next lesson" })).toBeVisible();
  await expect(mark(page)).toHaveCount(0);
  await page.goto("/my-learning");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fmy-learning$/);
  const origin = new URL(page.url()).origin;
  for (const method of ["PUT", "DELETE"]) expect((await page.request.fetch(`/api/my-learning/courses/${courseId(grid)}`, { method, headers: { origin } })).status(), method).toBe(401);
});

test("a member saves courses, finds them on another device, removes one and saves it again", async ({ page, browser, baseURL }) => {
  test.setTimeout(90_000);
  const name = someone();
  await signInAsNew(page, name);
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "My learning" }).click();
  await expect(title(page, "My learning")).toBeVisible();
  await expect(page).toHaveTitle("My learning · Patria Learn");
  await expect(page.getByRole("heading", { name: "You have not saved a course yet" })).toBeVisible();

  for (const course of [figma, grid]) {
    await page.goto(`/courses/${courseId(course)}`);
    await save(page).press("Enter");
    // The same button, so the focus is still on it.
    await expect(remove(page)).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  }
  await page.reload();
  await expect(remove(page)).toBeVisible();
  await page.getByRole("link", { name: "See My learning" }).click();
  await expect(title(page, "My learning")).toBeVisible();
  // The last saved first, without a reload.
  await expect.poll(() => names(page)).toEqual([grid, figma]);
  await page.goBack();
  await expect(remove(page)).toBeVisible();
  await page.goForward();
  await expect(title(page, "My learning")).toBeVisible();

  const phone = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } });
  await signInAsNew(phone, name);
  await phone.goto("/my-learning");
  expect(await names(phone)).toEqual([grid, figma]);
  await phone.close();

  await saved(page).filter({ hasText: figma }).getByRole("button", { name: "Remove" }).click();
  await expect(page.locator("main [tabindex='-1']").filter({ hasText: `${figma} is off this list.` })).toBeFocused();
  await expect.poll(() => names(page)).toEqual([grid]);
  await page.getByRole("button", { name: "Save it again" }).click();
  await expect.poll(() => names(page)).toEqual([figma, grid]);

  await saved(page).getByRole("link", { name: grid }).click();
  await remove(page).click();
  await expect(save(page)).toBeFocused();
  await page.goto("/my-learning");
  expect(await names(page)).toEqual([figma]);
});

test("a member marks lessons as finished, and goes on with the next one on another device", async ({ page, browser, baseURL }) => {
  test.setTimeout(90_000);
  const name = someone();
  await signInAsNew(page, name);
  await page.goto(`/courses/${courseId(figma)}`);
  await page.getByRole("link", { name: "Start reading" }).click();
  const beside = page.getByRole("navigation", { name: "Lessons" }).getByRole("link");
  await expect(title(page, "Turn it on")).toBeVisible();
  await mark(page).press("Enter");
  await expect(unmark(page)).toBeFocused();
  // The list beside the lesson says so too, without a reload, and only for this lesson.
  await expect(beside.filter({ hasText: "Finished" })).toHaveText([/Turn it on/]);
  // Paper has no use for a button.
  await page.emulateMedia({ media: "print" });
  await expect(title(page, "Turn it on")).toBeVisible();
  await expect(unmark(page)).toBeHidden();
  await expect(page.getByRole("link", { name: "See My learning" })).toBeHidden();
  await page.emulateMedia({ media: "screen" });

  const phone = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } });
  await signInAsNew(phone, name);
  await phone.goto("/my-learning");
  const row = saved(phone).filter({ hasText: figma });
  await expect(row).toContainText("1 of 5 finished");
  await row.getByRole("link", { name: "Go on with lesson 2" }).click();
  await expect(title(phone, "Padding and spacing")).toBeVisible();
  // Each lesson has its own button, also when the next page comes without a reload.
  await expect(mark(phone)).toBeVisible();
  await mark(phone).click();
  await expect(unmark(phone)).toBeVisible();
  await phone.close();

  // This browser stopped at lesson 1, which is finished. So the button leads on from there.
  await page.goto(`/courses/${courseId(figma)}`);
  await expect(page.getByText("2 of 5 finished")).toBeVisible();
  for (const [number, lesson] of [[3, "Hug, fill and fixed"], [4, "A button"], [5, "A card"]] as const) {
    await page.getByRole("link", { name: `Go on with lesson ${number}` }).click();
    await expect(title(page, lesson)).toBeVisible();
    await mark(page).click();
    await expect(unmark(page)).toBeVisible();
    await page.goto(`/courses/${courseId(figma)}`);
  }
  await expect(page.getByRole("link", { name: "Read it again" })).toBeVisible();
  await page.goto("/my-learning");
  await expect(saved(page)).toContainText(["5 of 5 finished"]);
  await expect(saved(page).getByRole("link", { name: /Go on|Start/ })).toHaveCount(0);

  await page.goto(`/courses/${courseId(figma)}`);
  await page.getByRole("link", { name: /A button/ }).click();
  await unmark(page).click();
  await expect(mark(page)).toBeFocused();
  await page.goto("/my-learning");
  await expect(saved(page)).toContainText(["4 of 5 finished"]);
  await expect(saved(page).getByRole("link", { name: "Go on with lesson 4" })).toBeVisible();
});

test("a course that is unpublished leaves the list without a trace, and can't be saved", async ({ page }) => {
  await signInAsNew(page, someone());
  const headers = { origin: new URL(page.url()).origin };
  const id = courseId("Naming CSS classes");
  const put = async () => (await page.request.put(`/api/my-learning/courses/${id}`, { headers })).status();
  expect(await put()).toBe(404);
  try {
    run(`UPDATE courses SET status = 'published' WHERE id = ${id}`);
    await page.goto(`/courses/${id}`);
    await save(page).click();
    await expect(remove(page)).toBeVisible();
    await page.goto("/my-learning");
    expect(await names(page)).toEqual(["Naming CSS classes"]);
    await page.goto(`/courses/${id}`);
    await remove(page).click();
    await expect(save(page)).toBeVisible();
    run(`UPDATE courses SET status = 'unpublished' WHERE id = ${id}`);
    // The page is still open.
    await save(page).click();
    await expect(page.getByRole("status").filter({ hasText: "This course isn't published any more." })).toBeVisible();
    // What they were reading stays.
    await expect(save(page)).toBeFocused();
    await expect(title(page, "Naming CSS classes")).toBeVisible();
  } finally {
    run(`UPDATE courses SET status = 'unpublished' WHERE id = ${id}`);
  }
  // Refused on purpose, and a browser writes that down.
  expect(errors.filter((error) => !error.includes("404"))).toEqual([]);
});

test("the pages are sound in light, in dark and on a phone", async ({ page }) => {
  test.slow();
  await signInAsNew(page, someone());
  const sound = async () => {
    for (const [mode, width] of [["light", 1280], ["dark", 1280], ["light", 390], ["dark", 320]] as const) {
      await showIn(page, mode);
      await page.setViewportSize({ width, height: 844 });
      await isSound(page, errors);
    }
  };
  await page.goto("/my-learning");
  await sound();
  await page.goto(`/courses/${courseId(grid)}`);
  await sound();
  await save(page).click();
  await expect(remove(page)).toBeVisible();
  await sound();
  await page.getByRole("link", { name: "Start reading" }).click();
  await mark(page).click();
  await expect(unmark(page)).toBeVisible();
  await sound();
  await page.goto("/my-learning");
  await expect(saved(page)).toContainText(["finished"]);
  await sound();
});

test("with one more link in the header, the search box keeps its room", async ({ page }) => {
  const name = someone();
  await signInAsNew(page, name);
  giveRole(name, "mentor");
  await page.goto("/privacy");
  const links = page.getByRole("navigation", { name: "Site" });
  const mode = page.getByRole("banner").getByRole("button", { name: "Switch to dark" });
  for (const width of [700, 832, 900, 1023, 1024, 1280]) {
    await page.setViewportSize({ width, height: 600 });
    await expect(links).toBeVisible({ visible: width >= 1024 });
    const [search, button] = [(await page.getByRole("searchbox").boundingBox())!, (await mode.boundingBox())!];
    expect(search.width, String(width)).toBeGreaterThan(200);
    const apart = search.x + search.width <= button.x || button.y + button.height <= search.y;
    expect(apart, `${width}: the search box lies over the button`).toBe(true);
  }
});
