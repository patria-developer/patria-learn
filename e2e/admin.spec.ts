/** What an admin does, and what nobody else can. It changes courses and topics, so it runs in a throwaway stack only. */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { devStack, sql, testStack } from "../scripts/lib/stack";
import { inTestStack, isSound, lateScript, showIn, signIn, version, watchErrors } from "./helpers";

// MAY_CHANGE is for another copy of the site that may be thrown away, with sample-data.sql in it.
test.skip(!inTestStack && !process.env.MAY_CHANGE, "changes courses and topics");
// One after the other: they change what the next one looks at.
test.describe.configure({ mode: "serial" });
const errors = watchErrors();

const course = "Responsive layouts with CSS Grid";
const item = (page: Page, list: string, title: string) =>
  page.getByRole("list", { name: list, exact: true }).getByRole("listitem").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
const filter = (page: Page) => page.getByRole("navigation", { name: "Topics" }).getByRole("link");

/** A page of its own, for someone else. Nobody is signed in without a name. */
async function visitor(browser: Browser, baseURL: string | undefined, name?: string) {
  // A context of its own, which axe needs too.
  const page = await (await browser.newContext({ baseURL })).newPage();
  if (name) await signIn(page, name);
  return page;
}
/** The number at the end of where a link leads, or in the middle of it. */
const numberIn = async (page: Page, list: string, title: string) =>
  Number(/\d+/.exec((await item(page, list, title).getByRole("heading").getByRole("link").getAttribute("href"))!)![0]);

test("a member who isn't an admin is refused, and nobody signed in is asked to", async ({ page, request }) => {
  const answer = await request.get("/admin", { maxRedirects: 0 });
  expect([answer.status(), answer.headers().location]).toEqual([307, "/sign-in?next=%2Fadmin"]);

  await signIn(page, "Dimas");
  expect((await page.goto("/admin"))?.status()).toBe(403);
  await expect(page.getByRole("heading", { level: 1, name: "Only admins can open this page" })).toBeVisible();
  await expect(page).toHaveTitle("Only admins · Patria Learn");
  await expect(page.locator("body")).not.toContainText("Published courses");
  await expect(page.locator("body")).not.toContainText("Taken off by an admin");
  await isSound(page, errors.filter((error) => !error.includes("403")));
});

test("an admin finds a published course by its title or its author", async ({ page }) => {
  await signIn(page, "Admin Sari", "/admin");
  const box = page.getByRole("searchbox", { name: "Search the courses below by title or author" });
  await box.fill("rina grid");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/admin\?q=rina(\+|%20)grid$/);
  await expect(page.getByRole("list", { name: "Published courses" }).getByRole("heading")).toHaveText([course]);
  const [newest, topics] = [(await page.getByRole("list", { name: "Published courses" }).boundingBox())!, (await page.getByRole("list", { name: "Topics" }).boundingBox())!];
  expect(newest.x + newest.width).toBeLessThan(topics.x);
  await isSound(page, errors);
  await box.fill("zzzz");
  await box.press("Enter");
  await expect(page.getByRole("heading", { name: "No published course matches “zzzz”" })).toBeVisible();
  await page.getByRole("link", { name: "Clear search" }).click();
  await expect(item(page, "Published courses", course)).toBeVisible();
  // "Show more" keeps the words, and the cursor goes to the first course it added.
  await page.goto("/admin?q=e");
  const rows = page.getByRole("list", { name: "Published courses" }).getByRole("listitem");
  await expect(rows).toHaveCount(20);
  const showMore = page.getByRole("link", { name: /^Show \d+ more$/ }).first();
  await expect(showMore).toHaveAttribute("href", "/admin?q=e&more=2");
  await showMore.press("Enter");
  await expect(page).toHaveURL(/\/admin\?q=e&more=2$/);
  await expect.poll(() => rows.count()).toBeGreaterThan(20);
  await expect(rows.nth(20).getByRole("link")).toBeFocused();
});

test("nobody, a member and another site change nothing through /api/admin", async ({ page, browser, baseURL, request }) => {
  const origin = new URL(baseURL!).origin;
  await signIn(page, "Admin Sari");
  await page.goto("/admin");
  const published = await numberIn(page, "Published courses", course);
  const rina = await visitor(browser, baseURL, "Rina");
  await rina.goto("/my-courses");
  const off = await numberIn(rina, "My courses", "Learn all of CSS in one hour");
  await page.goto("/");
  const topic = Number(new URL((await filter(page).filter({ hasText: /^Backend/ }).getAttribute("href"))!, origin).searchParams.get("topic"));
  const calls = [
    ["put", `/api/admin/courses/${published}/taken-off`],
    ["delete", `/api/admin/courses/${off}/taken-off`],
    ["post", "/api/admin/topics"],
    ["put", `/api/admin/topics/${topic}`],
    ["put", `/api/admin/topics/${topic}/hidden`],
    ["delete", `/api/admin/topics/${topic}/hidden`],
  ] as const;
  const shown = async () => {
    await page.goto("/admin");
    const lists = await page.getByRole("list", { name: /^(Published courses|Taken off by an admin|Topics)$/ }).getByRole("heading").allTextContents();
    return [lists, await page.getByRole("list", { name: "Topics" }).getByText("Hidden", { exact: true }).count()];
  };
  const before = await shown();
  const member = await visitor(browser, baseURL, "Dimas");
  for (const [method, address] of calls) {
    const send = (from: typeof request, sentFrom: string) => from[method](address, { headers: { origin: sentFrom }, data: { name: "Changed" } });
    expect((await send(request, origin)).status(), `nobody, ${method} ${address}`).toBe(401);
    expect((await send(member.request, origin)).status(), `member, ${method} ${address}`).toBe(403);
    expect((await send(page.request, "http://evil.example")).status(), `another site, ${method} ${address}`).toBe(403);
  }
  expect(await shown()).toEqual(before);
  await Promise.all([rina.close(), member.close()]);
});

test("a course an admin unpublishes is gone for readers at once, and its author can publish it only after an admin allows it", async ({ page, browser, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await signIn(page, "Admin Sari");
  await page.goto("/admin");
  const address = (await item(page, "Published courses", course).getByRole("link", { name: course }).getAttribute("href"))!;
  const reader = await visitor(browser, baseURL);
  expect((await reader.goto(address))?.status()).toBe(200);

  // Still the same page afterwards: nothing was loaded again.
  await page.evaluate(() => Object.assign(window, { stayed: true }));
  await item(page, "Published courses", course).getByRole("button", { name: "Take off" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("only after an admin allows it");
  await dialog.getByRole("button", { name: "Take off" }).click();
  await expect(item(page, "Taken off by an admin", course)).toBeVisible();
  await expect(item(page, "Published courses", course)).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: `“${course}” is off the catalog. Rina can publish it again only after you allow it.` })).toBeVisible();
  expect(await page.evaluate(() => "stayed" in window)).toBe(true);

  expect((await reader.goto(address))?.status()).toBe(404);
  await expect(reader.getByRole("heading", { name: "This page doesn't exist" })).toBeVisible();
  await reader.goto("/?q=grid+rina");
  await expect(reader.getByRole("heading", { name: "No course or lesson matches “grid rina”." })).toBeVisible();
  await reader.goto("/");
  await expect(reader.getByRole("link", { name: course })).toHaveCount(0);

  const rina = await visitor(browser, baseURL, "Rina");
  await rina.goto("/my-courses");
  const mine = item(rina, "My courses", course);
  await expect(mine).toContainText("Taken off");
  await expect(mine.getByRole("link", { name: "See what readers see" })).toHaveCount(0);
  const refused = await rina.request.put(`/api/my-courses/${await numberIn(rina, "My courses", course)}/published`, { headers: { origin } });
  expect([refused.status(), await refused.json()]).toEqual([409, { ok: false, why: "taken-off" }]);

  await item(page, "Taken off by an admin", course).getByRole("button", { name: "Allow again" }).click();
  await expect(item(page, "Taken off by an admin", course)).toHaveCount(0);
  // Nobody has read what its author changed since, so this publishes nothing.
  expect((await reader.goto(address))?.status()).toBe(404);
  await expect(item(page, "Published courses", course)).toHaveCount(0);
  const allowed = await rina.request.put(`/api/my-courses/${await numberIn(rina, "My courses", course)}/published`, { headers: { origin } });
  expect(allowed.status()).toBe(200);
  expect((await reader.goto(address))?.status()).toBe(200);
  await Promise.all([reader.close(), rina.close()]);
});

test("topics an admin changes are changed in the catalog's filter", async ({ page, browser, baseURL }) => {
  await signIn(page, "Admin Sari");
  await page.goto("/admin");
  const reader = await visitor(browser, baseURL);
  const readerSees = async () => {
    await reader.goto("/");
    // Without the number of courses behind each name.
    return (await filter(reader).allTextContents()).map((topic) => topic.replace(/\d+$/, ""));
  };
  const add = async (name: string) => {
    await page.getByLabel("New topic").fill(name);
    await page.getByLabel("New topic").press("Enter");
    // Nothing else can be sent until the page is up to date.
    await expect(page.getByRole("button", { name: "Add topic" })).not.toHaveAttribute("aria-busy");
  };
  for (const [name, refusal] of [
    ["backend", "There is a topic with that name already."],
    ["   ", "Give the topic a name."],
    ["a".repeat(41), "A topic's name has at most 40 letters."],
  ] as const) {
    await add(name);
    await expect(page.getByText(refusal)).toBeVisible();
  }

  await add("Testing");
  await expect(item(page, "Topics", "Testing")).toContainText("0 published courses");
  await expect(page.getByLabel("New topic")).toHaveValue("");
  expect(await readerSees()).toContain("Testing");

  const renameButton = item(page, "Topics", "Testing").getByRole("button", { name: "Rename" });
  await renameButton.click();
  // The row turns into a field, with the cursor in it. Escape leaves it and goes back to the button.
  const field = page.getByLabel("New name for Testing");
  await expect(field).toBeFocused();
  await field.press("Escape");
  await expect(renameButton).toBeFocused();
  await renameButton.click();
  await field.fill("Design");
  await field.press("Enter");
  const row = page.getByRole("list", { name: "Topics" }).getByRole("listitem").filter({ has: field });
  await expect(row.getByRole("alert")).toContainText("There is a topic with that name already.");
  await field.fill("Quality");
  await row.getByRole("button", { name: "Save" }).click();
  await expect(field).toHaveCount(0);
  await expect(item(page, "Topics", "Quality")).toBeVisible();
  expect(await readerSees()).toContain("Quality");

  await item(page, "Topics", "Quality").getByRole("button", { name: "Hide" }).click();
  await expect(item(page, "Topics", "Quality")).toContainText("Hidden");
  expect(await readerSees()).not.toContain("Quality");
  await item(page, "Topics", "Quality").getByRole("button", { name: "Show" }).click();
  await expect(item(page, "Topics", "Quality")).not.toContainText("Hidden");
  expect(await readerSees()).toContain("Quality");
  // Left out of the filter for whatever runs after this.
  await item(page, "Topics", "Quality").getByRole("button", { name: "Hide" }).click();
  await expect(item(page, "Topics", "Quality")).toContainText("Hidden");
  await reader.close();
});

test("the admin page and its refusal are sound in light, in dark and on a phone", async ({ page, browser, baseURL }) => {
  test.slow();
  await signIn(page, "Admin Sari");
  const member = await visitor(browser, baseURL, "Dimas");
  for (const [mode, width] of [["light", 1280], ["dark", 1280], ["light", 390], ["dark", 320]] as const) {
    for (const each of [page, member]) {
      await showIn(each, mode);
      await each.setViewportSize({ width, height: 844 });
    }
    await page.goto("/admin");
    await expect(page.locator('[data-page="admin"]')).toBeVisible();
    await isSound(page, errors);
    await page.getByRole("button", { name: "Take off" }).first().click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    // Still fading in, its colors are too pale.
    await page.waitForTimeout(600);
    await isSound(page, errors);
    await member.goto("/admin");
    await isSound(member, []);
  }
  await member.close();
});

test("by keyboard, the focus goes to the answer about the course", async ({ page }) => {
  await signIn(page, "Admin Sari");
  await page.goto("/admin");
  /** The line that says what happened, which takes the focus. */
  const answer = (says: string) => page.locator("main [tabindex='-1']").filter({ hasText: says });
  await item(page, "Published courses", course).getByRole("button", { name: "Take off" }).press("Enter");
  await page.getByRole("alertdialog").getByRole("button", { name: "Take off" }).press("Enter");
  await expect(item(page, "Published courses", course)).toHaveCount(0);
  await expect(answer("is off the catalog")).toBeFocused();
  // The next Tab is on "Allow again" in the answer: the way to take it back.
  await page.keyboard.press("Tab");
  await expect(answer("is off the catalog").getByRole("button", { name: "Allow again" })).toBeFocused();
  await item(page, "Taken off by an admin", course).getByRole("button", { name: "Allow again" }).press("Enter");
  await expect(item(page, "Taken off by an admin", course)).toHaveCount(0);
  await expect(answer(`Rina can publish “${course}” again`)).toBeFocused();
  // Allowed, not put back: its author publishes it again.
  await page.context().clearCookies();
  await signIn(page, "Rina");
  await page.goto("/my-courses");
  await item(page, "My courses", course).getByRole("heading").getByRole("link").click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("main")).toContainText("Anyone can read it.");
});

test("a long list of courses that were taken off is read 20 more at a time, and leaves the other list as it is", async ({ page }) => {
  const run = (text: string) => sql(inTestStack ? testStack : devStack, version, text);
  run(`INSERT INTO courses (title, level, topic_id, author_name, status, taken_off_at) SELECT 'Many taken off ' || n, 'Beginner', (SELECT min(id) FROM topics), 'Ana', 'unpublished', now() + n * interval '1 minute' FROM generate_series(1, 41) n`);
  try {
    await signIn(page, "Admin Sari", "/admin");
    const list = page.getByRole("list", { name: "Taken off by an admin", exact: true });
    const titles = () => list.getByRole("heading").allTextContents();
    const published = () => page.getByRole("list", { name: "Published courses", exact: true }).getByRole("heading").allTextContents();
    const before = await published();
    expect(await titles()).toEqual(Array.from({ length: 20 }, (_, index) => `Many taken off ${41 - index}`));
    const more = page.locator("#taken-off").getByRole("link", { name: /^Show \d+ more$/ });
    await more.click();
    await expect(page).toHaveURL(/\/admin\?off=2$/);
    await expect(list.getByRole("listitem")).toHaveCount(40);
    await more.click();
    await expect(page).toHaveURL(/\/admin\?off=3$/);
    await expect.poll(titles).toContain("Many taken off 1");
    await expect(more).toHaveCount(0);
    expect(await published()).toEqual(before);
    await isSound(page, errors);
    // The search is in both lists, and starts them from their first 20.
    await page.getByRole("searchbox", { name: "Search the courses below by title or author" }).fill("many off 7");
    await expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ q: "many off 7" });
    await expect.poll(titles).toEqual(["Many taken off 37", "Many taken off 27", "Many taken off 17", "Many taken off 7"]);
    await page.getByRole("link", { name: "Clear search" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(list.getByRole("listitem")).toHaveCount(20);
  } finally {
    run("DELETE FROM courses WHERE title LIKE 'Many taken off %'");
  }
});

test("the lists are put in order, and without the page's script search, order and more still work", async ({ page, browser, baseURL }) => {
  await signIn(page, "Admin Sari", "/admin");
  const titles = (on: typeof page) => on.getByRole("list", { name: "Published courses" }).getByRole("heading").allTextContents();
  const newest = await titles(page);
  await page.getByRole("combobox", { name: "Order of the courses" }).selectOption("title");
  await expect(page).toHaveURL(/\/admin\?sort=title$/);
  await expect.poll(() => titles(page)).not.toEqual(newest);
  const byTitle = await titles(page);
  expect(byTitle).toEqual([...byTitle].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })));

  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, storageState: await page.context().storageState() });
  const plain = await context.newPage();
  await plain.goto("/admin");
  await plain.getByRole("searchbox", { name: "Search the courses below by title or author" }).fill("e");
  await plain.getByRole("combobox", { name: "Order of the courses" }).selectOption("title");
  await plain.getByRole("search", { name: "Search the courses below by title or author" }).getByRole("button", { name: "Show" }).click();
  await expect(plain).toHaveURL(/\/admin\?q=e&sort=title$/);
  await plain.getByRole("link", { name: /^Show \d+ more$/ }).first().click();
  await expect(plain).toHaveURL(/\/admin\?q=e&sort=title&more=2$/);
  expect((await titles(plain)).length).toBeGreaterThan(20);
  await context.close();
});

test("an order and a search from before the page's script works are kept", async ({ page }) => {
  await signIn(page, "Admin Sari", "/admin");
  const box = page.getByRole("searchbox", { name: "Search the courses below by title or author" });
  const order = page.getByRole("combobox", { name: "Order of the courses" });
  let ready = await lateScript(page, "/admin");
  await order.selectOption("title");
  await ready();
  await expect(page).toHaveURL(/\/admin\?sort=title$/);
  await expect(order).toHaveValue("title");

  ready = await lateScript(page, "/admin?sort=title");
  await box.fill("css");
  await order.selectOption("author");
  await ready();
  await expect(page).toHaveURL(/\/admin\?q=css&sort=author$/);
  await expect(box).toHaveValue("css");

  // Nothing was changed, so nothing is asked.
  ready = await lateScript(page, "/admin?q=css&sort=author");
  await ready();
  await expect(order).toHaveValue("author");
  await expect(page).toHaveURL(/\/admin\?q=css&sort=author$/);
});
