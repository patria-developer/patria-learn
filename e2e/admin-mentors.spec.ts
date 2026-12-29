/** An admin answers who asks to become a mentor, and gives and takes the role. It changes members, so it runs in a throwaway stack only. */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { inTestStack, isSound, run, showIn, signIn, signInAsNew, watchErrors } from "./helpers";

// MAY_CHANGE is for another copy of the site that may be thrown away, with sample-data.sql in it.
test.skip(!inTestStack && !process.env.MAY_CHANGE, "changes members");
const errors = watchErrors();
/** Everyone in here is new, so no other test looks at them. */
const someone = () => `Person ${Math.random().toString(36).slice(2, 8)}`;
const item = (page: Page, list: string, name: string) => page.getByRole("list", { name: list, exact: true }).getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
/** The line that says what happened, which takes the focus. */
const answer = (page: Page, says: string) => page.locator("main [tabindex='-1']").filter({ hasText: says });
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const student = async (browser: Browser, baseURL: string | undefined, name: string) => {
  const page = await browser.newPage({ baseURL });
  await signInAsNew(page, name);
  return page;
};
const ask = async (page: Page, headline: string) => {
  const data = { headline, bio: "I look after databases.\n\nI want to teach.", expertise: "SQL, Docker", portfolioUrl: "example.org/me" };
  const sent = await page.request.post("/api/mentor-applications", { headers: { origin: new URL(page.url()).origin }, data });
  expect(await sent.json()).toEqual({ ok: true });
};
const dialog = (page: Page) => page.getByRole("dialog");

test("an admin declines with a note, the student asks again, and after a yes they can write at once", async ({ page, browser, baseURL }) => {
  test.setTimeout(90_000);
  const name = someone();
  const asker = await student(browser, baseURL, name);
  await ask(asker, "Backend developer");

  await signIn(page, "Admin Sari", "/admin");
  await page.getByRole("navigation", { name: "Admin pages" }).getByRole("link", { name: /^Mentors, \d+ waiting$/ }).click();
  await expect(title(page, "Mentors")).toBeVisible();
  const asked = item(page, "Applications", name);
  await expect(asked).toContainText("Backend developer");
  await expect(asked).toContainText("I want to teach.");
  await expect(asked).toContainText("SQL, Docker");
  await expect(asked.getByRole("link", { name: "example.org/me" })).toHaveAttribute("href", "https://example.org/me");

  await asked.getByRole("button", { name: "Decline" }).click();
  await expect(dialog(page)).toContainText(`Decline the application of ${name}?`);
  await dialog(page).getByRole("textbox", { name: "A note, if you like" }).fill("Which course would you write first?");
  await dialog(page).getByRole("button", { name: "Decline" }).click();
  await expect(asked).toHaveCount(0);
  await expect(answer(page, `You declined the application of ${name}.`)).toBeFocused();

  await asker.goto("/become-a-mentor");
  await expect(asker.getByRole("status").filter({ hasText: "Which course would you write first?" })).toBeVisible();
  expect((await asker.goto("/my-courses/new"))!.status()).toBe(403);
  await ask(asker, "Backend developer, first course: slow queries");

  await page.reload();
  await expect(asked).toContainText("slow queries");
  await asked.getByRole("button", { name: "Approve" }).press("Enter");
  await dialog(page).getByRole("textbox", { name: "A note, if you like" }).fill("Welcome!");
  await dialog(page).getByRole("button", { name: "Approve" }).press("Enter");
  await expect(answer(page, `${name} is a mentor now.`)).toBeFocused();
  await expect(asked).toHaveCount(0);

  expect((await asker.goto("/my-courses/new"))!.status()).toBe(200);
  await asker.goto("/become-a-mentor");
  await expect(title(asker, "You're a mentor")).toBeVisible();
  await expect(asker.getByRole("status").filter({ hasText: "Welcome!" })).toBeVisible();
  await asker.close();
});

test("an application that another admin answered meanwhile is said to be answered, and leaves the list", async ({ page, browser, baseURL }) => {
  const name = someone();
  const asker = await student(browser, baseURL, name);
  await ask(asker, "Tester");
  await signIn(page, "Admin Sari", "/admin/mentors");
  await item(page, "Applications", name).getByRole("button", { name: "Approve" }).click();
  run(`UPDATE mentor_applications SET status = 'declined', reviewed_at = now() WHERE member_id = (SELECT id FROM members WHERE name = '${name}')`);
  await dialog(page).getByRole("button", { name: "Approve" }).click();
  await expect(answer(page, "Someone else answered this application already.")).toBeFocused();
  await expect(item(page, "Applications", name)).toHaveCount(0);
  expect((await asker.goto("/my-courses/new"))!.status()).toBe(403);
  await asker.close();
});

test("an admin finds a member by name, makes them a mentor, and takes the role away and gives it back", async ({ page, browser, baseURL }) => {
  const name = someone();
  const member = await student(browser, baseURL, name);
  await signIn(page, "Admin Sari", "/admin/mentors");
  // Without a search only mentors are listed.
  await expect(item(page, "Members", "Bayu")).toContainText("Mentor");
  await expect(item(page, "Members", name)).toHaveCount(0);
  const box = page.getByRole("searchbox", { name: "Search members by name" });
  await box.fill(name.toUpperCase());
  await box.press("Enter");
  await expect(page).toHaveURL(/\/admin\/mentors\?q=/);
  const found = item(page, "Members", name);
  await expect(found).toContainText("Student");
  await expect(found).toContainText("0 published courses");

  await found.getByRole("button", { name: "Make a mentor" }).click();
  await expect(answer(page, `${name} is a mentor now.`)).toBeFocused();
  await expect(found.getByRole("button")).toHaveText(["Take the role away"]);
  expect((await member.goto("/my-courses/new"))!.status()).toBe(200);

  await found.getByRole("button", { name: "Take the role away" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("What they published stays online");
  await page.getByRole("alertdialog").getByRole("button", { name: "Take it away" }).click();
  await expect(answer(page, `${name} is a student now.`)).toBeFocused();
  await expect(found).toContainText("Student");
  expect((await member.goto("/my-courses/new"))!.status()).toBe(403);
  await page.getByRole("button", { name: "Give it back" }).click();
  await expect(found.getByRole("button", { name: "Take the role away" })).toBeVisible();
  expect((await member.goto("/my-courses/new"))!.status()).toBe(200);

  await box.fill("nobody has this name");
  await box.press("Enter");
  await expect(page.getByRole("heading", { name: "No member matches “nobody has this name”" })).toBeVisible();
  await page.getByRole("link", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/admin\/mentors$/);
  await member.close();
});

test("only admins see it or change a role", async ({ page, browser, baseURL }) => {
  await page.goto("/admin/mentors");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fadmin%2Fmentors$/);
  const name = someone();
  const member = await student(browser, baseURL, name);
  expect((await member.goto("/admin/mentors"))!.status()).toBe(403);
  await expect(title(member, "Only admins can open this page")).toBeVisible();
  const id = run(`SELECT id FROM members WHERE name = '${name}'`).trim();
  const headers = { origin: new URL(member.url()).origin };
  for (const [method, path] of [["PUT", `/api/admin/mentors/${id}`], ["DELETE", `/api/admin/mentors/${id}`], ["PUT", "/api/admin/mentors/applications/1"]] as const) {
    expect((await page.request.fetch(path, { method, headers })).status(), `nobody, ${method} ${path}`).toBe(401);
    expect((await member.request.fetch(path, { method, headers })).status(), `member, ${method} ${path}`).toBe(403);
  }
  expect(run(`SELECT role FROM members WHERE id = '${id}'`).trim()).toBe("student");
  await member.close();
});

test("the page is sound in light, in dark and on a phone, also with a dialog open", async ({ page, browser, baseURL }) => {
  test.slow();
  const asker = await student(browser, baseURL, someone());
  await ask(asker, "Someone whose application stays");
  await asker.close();
  await signIn(page, "Admin Sari", "/admin/mentors");
  for (const [mode, width] of [["light", 1280], ["dark", 1280], ["light", 390], ["dark", 320], ["light", 2048]] as const) {
    await showIn(page, mode);
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/admin/mentors");
    await isSound(page, errors);
  }
  await page.getByRole("button", { name: "Decline" }).first().click();
  await expect(dialog(page)).toBeVisible();
  // Still fading in, its colors are too pale.
  await page.waitForTimeout(600);
  await isSound(page, errors);
});
