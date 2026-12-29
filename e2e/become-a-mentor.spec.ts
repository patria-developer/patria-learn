/** A student asks to become a mentor. It signs people in and answers for the admin, so it runs in a throwaway stack only. */
import { expect, test, type Page } from "@playwright/test";
import { giveRole, inTestStack, isSound, openAccountMenu, run, showIn, signIn, signInAsNew, watchErrors } from "./helpers";

// MAY_CHANGE is for another copy of the site that may be thrown away.
test.skip(!inTestStack && !process.env.MAY_CHANGE, "signs people in");
const errors = watchErrors();
/** Everyone in here is new, so no other test looks at them. */
const someone = () => `Asks ${Math.random().toString(36).slice(2, 8)}`;
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const field = (page: Page, name: "Who you are, in one line" | "About you" | "What you can teach" | "A link to your work, if you have one") => page.getByRole("textbox", { name });
const fill = async (page: Page, headline: string) => {
  await field(page, "Who you are, in one line").fill(headline);
  await field(page, "About you").fill("I look after databases.\n\nI want to teach.");
  await field(page, "What you can teach").fill("SQL, Docker");
};
const everywhere = async (page: Page, seen: string[]) => {
  for (const [mode, width] of [["light", 1280], ["dark", 1280], ["light", 390], ["dark", 320]] as const) {
    await showIn(page, mode);
    await page.setViewportSize({ width, height: 844 });
    await isSound(page, seen);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
};
/** What an admin does. */
const answer = (name: string, status: "approved" | "declined", note: string) =>
  run(`UPDATE mentor_applications SET status = '${status}', review_note = '${note}', reviewed_at = now() WHERE status = 'pending' AND member_id = (SELECT id FROM members WHERE name = '${name}')`);

test("a student asks, sees that it waits, and after a no asks again", async ({ page }) => {
  test.setTimeout(90_000);
  const name = someone();
  await signInAsNew(page, name);
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Become a mentor" }).click();
  await expect(title(page, "Become a mentor")).toBeVisible();
  await expect(page).toHaveTitle("Become a mentor · Patria Learn");

  // Sent too soon, each field says what it needs, and the cursor is in the first of them.
  await page.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Say who you are in one line.")).toBeVisible();
  await expect(page.getByText("Write something about yourself.")).toBeVisible();
  await expect(page.getByText("Name at least one thing you can teach.")).toBeVisible();
  await expect(field(page, "Who you are, in one line")).toBeFocused();
  await fill(page, "Backend developer");
  await field(page, "A link to your work, if you have one").fill("my portfolio");
  await expect(page.getByText("This isn't a link.")).toBeVisible();
  await everywhere(page, errors);

  // The tab keeps what isn't sent.
  await page.reload();
  await expect(field(page, "Who you are, in one line")).toHaveValue("Backend developer");
  await expect(field(page, "About you")).toHaveValue("I look after databases.\n\nI want to teach.");
  await field(page, "A link to your work, if you have one").fill("example.org/me");
  await page.getByRole("button", { name: "Send application" }).click();
  await expect(title(page, "Your application is waiting")).toBeFocused();
  const sent = page.getByRole("region", { name: "What you sent" }).or(page.locator("section", { hasText: "What you sent" }));
  await expect(sent).toContainText("Backend developer");
  await expect(sent.getByRole("link")).toHaveAttribute("href", "https://example.org/me");
  await expect(sent.getByRole("link")).toHaveAttribute("rel", /nofollow/);
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith("patria:")))).toEqual([]);
  await everywhere(page, errors);

  answer(name, "declined", "Tell us more about the courses you have in mind.");
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "Tell us more about the courses you have in mind." })).toBeVisible();
  await expect(field(page, "Who you are, in one line")).toHaveValue("Backend developer");
  await everywhere(page, errors);
  await field(page, "About you").fill("I want to write a course about slow queries.");
  await page.getByRole("button", { name: "Send again" }).click();
  await expect(title(page, "Your application is waiting")).toBeVisible();
  await expect(sent).toContainText("slow queries");

  answer(name, "approved", "Welcome!");
  giveRole(name, "mentor");
  await page.reload();
  await expect(title(page, "You're a mentor")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Welcome!" })).toBeVisible();
  await everywhere(page, errors);
  await page.getByRole("main").getByRole("link", { name: "Write a course" }).click();
  await expect(title(page, "Write a course")).toBeVisible();
});

test("a second tab with something else in it is told that one waits already, and keeps its text", async ({ page }) => {
  await signInAsNew(page, someone());
  await page.goto("/become-a-mentor");
  const other = await page.context().newPage();
  await other.goto("/become-a-mentor");
  await fill(page, "From the first tab");
  await page.getByRole("button", { name: "Send application" }).click();
  await expect(title(page, "Your application is waiting")).toBeVisible();
  await fill(other, "From the second tab");
  await other.getByRole("button", { name: "Send application" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "Another application of yours is waiting already" })).toBeVisible();
  await expect(field(other, "Who you are, in one line")).toHaveValue("From the second tab");
  await other.reload();
  await expect(other.getByRole("main")).toContainText("From the first tab");
});

test("a visitor signs in first, and a mentor and an admin have nothing to ask", async ({ page, browser, baseURL }) => {
  await page.goto("/become-a-mentor");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fbecome-a-mentor$/);
  await expect(page.getByText("Then you can ask to become a mentor.")).toBeVisible();
  await signIn(page, "Admin Sari", "/become-a-mentor");
  await expect(title(page, "Admins don't ask")).toBeVisible();
  await expect(page.getByRole("link", { name: "Find yourself in the list" })).toHaveAttribute("href", "/admin/mentors?q=Admin+Sari");
  await isSound(page, errors);
  const mentor = await browser.newPage({ baseURL });
  await signIn(mentor, "Rina", "/become-a-mentor");
  await expect(title(mentor, "You're a mentor")).toBeVisible();
  await openAccountMenu(mentor);
  await expect(mentor.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  await expect(mentor.getByRole("menuitem", { name: "Become a mentor" })).toHaveCount(0);
  await mentor.close();
});
