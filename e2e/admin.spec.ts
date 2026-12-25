/** What an admin does, and what nobody else can. It changes courses and topics, so it runs in a throwaway stack only. */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { devStack, sql, testStack } from "../scripts/lib/stack";
import { inTestStack, isSound, showIn, signIn, version, watchErrors } from "./helpers";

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
  const box = page.getByRole("searchbox", { name: "Search title or author" });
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
  // Another page keeps the words.
  await page.goto("/admin?q=e");
  await expect(page.getByRole("navigation", { name: "Pages of the published courses" }).getByRole("link", { name: "Page 2" })).toHaveAttribute("href", "/admin?q=e&page=2");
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
  await expect(mine).toContainText("Taken off by an admin");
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

test("a long list of courses that were taken off has pages, and turning one leaves the other list where it is", async ({ page }) => {
  const run = (text: string) => sql(inTestStack ? testStack : devStack, version, text);
  run(`INSERT INTO courses (title, level, topic_id, author_name, status, taken_off_at) SELECT 'Many taken off ' || n, 'Beginner', (SELECT min(id) FROM topics), 'Ana', 'unpublished', now() + n * interval '1 minute' FROM generate_series(1, 41) n`);
  try {
    await signIn(page, "Admin Sari", "/admin?page=1");
    const titles = () => page.getByRole("list", { name: "Taken off by an admin", exact: true }).getByRole("heading").allTextContents();
    const newest = () => page.getByRole("list", { name: "Published courses", exact: true }).getByRole("heading").allTextContents();
    const before = await newest();
    expect(await titles()).toEqual(Array.from({ length: 20 }, (_, index) => `Many taken off ${41 - index}`));
    await page.getByRole("navigation", { name: "Pages of courses that were taken off" }).getByRole("link", { name: "Page 3" }).click();
    await expect(page).toHaveURL(/\/admin\?off=3#taken-off$/);
    await expect.poll(async () => (await titles())[0]).toBe("Many taken off 1");
    expect(await newest()).toEqual(before);
    await expect(page.getByRole("heading", { name: "Taken off by an admin" })).toBeInViewport();
    await isSound(page, errors);
    // Searching the newest courses, and clearing that, leaves this list where it is too.
    await page.getByRole("searchbox", { name: "Search title or author" }).fill("zzzz");
    await page.getByRole("searchbox", { name: "Search title or author" }).press("Enter");
    await expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ off: "3", q: "zzzz" });
    await page.getByRole("link", { name: "Clear search" }).click();
    await expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ off: "3" });
    expect((await titles())[0]).toBe("Many taken off 1");
  } finally {
    run("DELETE FROM courses WHERE title LIKE 'Many taken off %'");
  }
});
