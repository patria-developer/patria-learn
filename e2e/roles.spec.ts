/** What a student and a mentor may do, and what is left when an admin takes the role away. It signs people in and changes roles, so it runs in a throwaway stack only. */
import { expect, test, type Page } from "@playwright/test";
import { giveRole, inTestStack, isSound, openAccountMenu, run, showIn, signIn, signInAsNew, watchErrors } from "./helpers";

// MAY_CHANGE is for another copy of the site that may be thrown away, with sample-data.sql in it.
test.skip(!inTestStack && !process.env.MAY_CHANGE, "signs people in");
const errors = watchErrors();
/** Everyone in here is new, so no other test looks at them. */
const someone = () => `Role ${Math.random().toString(36).slice(2, 8)}`;
const refused = (page: Page) => page.getByRole("heading", { level: 1, name: "Only mentors can write courses" });
const headerLinks = (page: Page) => page.getByRole("banner").getByRole("navigation", { name: "Site" }).getByRole("link");
/** The browser notes each answer with status 403 as an error. */
const others = () => errors.filter((error) => !error.includes("403"));

test("a student reads, and is refused wherever something is written", async ({ page }) => {
  await signIn(page, "Wulan");
  await expect(headerLinks(page)).toHaveText(["Catalog", "My learning"]);
  await expect(page.getByRole("link", { name: "Write a course" })).toHaveCount(0);
  await openAccountMenu(page);
  await expect(page.getByRole("menuitem")).toHaveText(["My learning", "Become a mentor", "Sign out"]);

  // The same for a course that is there and one that isn't, so the answer tells nothing.
  for (const path of ["/my-courses", "/my-courses?show=draft", "/my-courses/new", "/my-courses/1", "/my-courses/1/1", "/my-courses/1/cover", "/my-courses/999999999"]) {
    expect((await page.goto(path))!.status(), path).toBe(403);
    await expect(refused(page), path).toBeVisible();
    await expect(page, path).toHaveTitle("Only mentors · Patria Learn");
    await expect(page.getByRole("main").getByRole("link", { name: "Become a mentor" })).toHaveAttribute("href", "/become-a-mentor");
  }
  for (const [mode, width] of [["light", 1280], ["dark", 390]] as const) {
    await showIn(page, mode);
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/my-courses");
    await isSound(page, others());
  }

  const headers = { origin: new URL(page.url()).origin };
  const say = async (method: string, path: string, data: unknown) => {
    const answer = await page.request.fetch(path, { method, headers, data });
    return [answer.status(), await answer.json()];
  };
  expect(await say("POST", "/api/my-courses", { title: "By a student" })).toEqual([403, { ok: false, why: "not-allowed" }]);
  expect(await say("PUT", "/api/my-courses/1/published", undefined)).toEqual([403, { ok: false, why: "not-allowed" }]);
  expect(await say("POST", "/api/images", Buffer.from("bytes"))).toEqual([403, { problem: "not-mentor" }]);
  expect(await say("POST", "/api/files?name=a.txt", Buffer.from("bytes"))).toEqual([403, { problem: "not-mentor" }]);
});

test("the role counts from the next page on. Without it, someone can still take away what they wrote", async ({ page }) => {
  test.setTimeout(90_000);
  const name = someone();
  await signInAsNew(page, name);
  giveRole(name, "mentor");
  await page.goto("/");
  await expect(headerLinks(page)).toHaveText(["Catalog", "My learning", "My courses"]);
  const headers = { origin: new URL(page.url()).origin };
  const [kept, other] = [`${name} kept`, `${name} other`];
  const make = async (title: string) => ((await (await page.request.post("/api/my-courses", { headers, data: { title } })).json()) as { course: { id: number } }).course.id;
  const id = await make(kept);
  await make(other);

  // The page is open while the role goes.
  await page.goto(`/my-courses/${id}`);
  giveRole(name, "student");
  await page.getByRole("textbox", { name: "Short description" }).fill("Typed as a student");
  await expect(page.getByRole("status").filter({ hasText: "Not saved. You aren't a mentor any more, so nothing can be saved here. Copy what you still need." })).toBeAttached({ timeout: 20_000 });
  await expect(page.getByRole("textbox", { name: "Short description" })).toHaveValue("Typed as a student");

  // As if the course was published before that.
  run(`UPDATE courses SET status = 'published', published_at = now(), description = 'About it', topic_id = (SELECT min(id) FROM topics) WHERE title = '${kept}'`);
  await page.goto("/my-courses");
  await expect(headerLinks(page)).toHaveText(["Catalog", "My learning", "My courses"]);
  await expect(page.getByRole("link", { name: "Write a course" })).toHaveCount(0);
  const row = (title: string) => page.getByRole("list", { name: "My courses" }).getByRole("listitem").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await expect(row(kept).getByRole("link", { name: kept })).toHaveAttribute("href", /^\/courses\//);
  await expect(row(other).getByRole("link")).toHaveCount(0);
  await expect(row(other).getByRole("button")).toHaveText(["Delete"]);
  for (const [mode, width] of [["light", 1280], ["dark", 1280], ["light", 390], ["dark", 320]] as const) {
    await showIn(page, mode);
    await page.setViewportSize({ width, height: 844 });
    await isSound(page, others());
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await row(kept).getByRole("button", { name: "Unpublish" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Unpublished “${kept}”.` })).toBeVisible();
  await expect(row(kept)).toContainText("Unpublished");
  await expect(row(kept).getByRole("button")).toHaveText(["Delete"]);
  expect((await page.goto(`/my-courses/${id}`))!.status()).toBe(403);

  await page.goto("/my-courses");
  await row(kept).getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete course" }).click();
  await expect(row(kept)).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: `Deleted “${kept}”.` })).toBeVisible();
  // After the last one there is no list any more.
  await row(other).getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete course" }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await expect(headerLinks(page)).toHaveText(["Catalog", "My learning"]);
  expect((await page.goto("/my-courses"))!.status()).toBe(403);
});
