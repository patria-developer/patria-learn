/** A mentor makes a page about themselves, and everyone reads it. It signs people in, so it runs in a throwaway stack only. */
import { expect, test, type Page } from "@playwright/test";
import { courseId, giveRole, inTestStack, isSound, openAccountMenu, run, showIn, signIn, signInAsNew, watchErrors } from "./helpers";

// MAY_CHANGE is for another copy of the site that may be thrown away, with sample-data.sql in it.
test.skip(!inTestStack && !process.env.MAY_CHANGE, "signs people in");
const errors = watchErrors();
/** Everyone in here is new, so no other test looks at them. */
const someone = () => `Mentors ${Math.random().toString(36).slice(2, 8)}`;
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const field = (page: Page, name: string | RegExp) => page.getByRole("textbox", { name });
const save = (page: Page) => page.getByRole("button", { name: "Save", exact: true });
const saved = (page: Page) => page.getByText("Saved. Everyone can read it now.");
const idOf = (name: string) => run(`SELECT id FROM members WHERE name = '${name}'`).trim();
const everywhere = async (page: Page) => {
  for (const [mode, width] of [["light", 1280], ["dark", 1280], ["light", 390], ["dark", 320]] as const) {
    await showIn(page, mode);
    await page.setViewportSize({ width, height: 844 });
    await isSound(page, errors);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
};
async function fill(page: Page, headline: string) {
  await field(page, "Who you are, in one line").fill(headline);
  await field(page, "More about you").fill("I look after databases.\n\nBring your query.");
  await field(page, "Languages you speak in a session").fill("Indonesian, English");
}

test("a visitor goes from a course to its author's page, and to their courses", async ({ page }) => {
  await page.goto(`/courses/${courseId("Responsive layouts with CSS Grid")}`);
  await page.locator('[data-page="course"]').getByRole("link", { name: "Rina" }).first().click();
  await expect(title(page, "Rina")).toBeVisible();
  await expect(page).toHaveTitle("Rina · Patria Learn");
  const main = page.getByRole("main");
  await expect(main).toContainText("Open for sessions");
  await expect(main).toContainText("Indonesian, English");
  await expect(main).toContainText("Jakarta (UTC+7)");
  // What only a student with a session gets isn't anywhere in the page, also not in what its script gets.
  expect(await page.content()).not.toMatch(/meet\.example\.org|Send a link to your page/);
  await everywhere(page);
  await main.getByRole("link", { name: "Responsive layouts with CSS Grid" }).click();
  await expect(title(page, "Responsive layouts with CSS Grid")).toBeVisible();
  // An author without a page leads to the list of their courses, as before.
  const [course, author] = run("SELECT courses.id || '|' || author_id FROM courses JOIN members ON members.id = author_id WHERE members.name = 'Nadia' AND status = 'published' LIMIT 1").trim().split("|");
  await page.goto(`/courses/${course}`);
  await page.locator('[data-page="course"]').getByRole("link", { name: "Nadia", exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`/\\?author=${author}$`));
});

test("nobody at an address is one and the same 404", async ({ page }) => {
  // The browser itself writes down that a page answered 404.
  for (const address of ["/mentors/nobody", "/mentors/sample-wulan", "/mentors/sample-dimas", "/mentors/a%20b", `/mentors/${"a".repeat(80)}`]) {
    expect((await page.goto(address))?.status(), address).toBe(404);
  }
});

test("only a mentor has a page to write", async ({ page }) => {
  await page.goto("/my-mentorship/profile");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fmy-mentorship%2Fprofile$/);
  await signInAsNew(page, someone());
  expect((await page.goto("/my-mentorship/profile"))?.status()).toBe(403);
  await expect(title(page, "Only mentors have a page about themselves")).toBeVisible();
  await openAccountMenu(page);
  await expect(page.getByRole("menuitem", { name: "My learning" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "My mentor page" })).toHaveCount(0);
});

test("a new mentor makes their page, and everyone sees it from then on", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const name = someone();
  await signInAsNew(page, name);
  giveRole(name, "mentor");
  await page.goto("/");
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "My mentor page" }).click();
  await expect(title(page, "My mentor page")).toBeVisible();
  await expect(page.getByText("Nobody sees this page until you save it.").first()).toBeVisible();
  // The zone of the browser is picked already.
  const here = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone.split("/").at(-1)!.replaceAll("_", " "));
  await expect(page.getByRole("combobox", { name: "Your time zone" })).toContainText(here);

  // Too soon: each field says what it needs, and the cursor is in the first one.
  await save(page).click();
  for (const words of ["Say who you are in one line.", "Write something about yourself.", "Name at least one language."]) await expect(page.getByText(words)).toBeVisible();
  await expect(field(page, "Who you are, in one line")).toBeFocused();
  await everywhere(page);
  await fill(page, "Backend developer");
  await page.getByRole("checkbox", { name: "Backend" }).press("Space");
  // Five at most: the sixth waits.
  for (const topic of ["Frontend", "Mobile", "Design", "English"]) await page.getByRole("checkbox", { name: topic }).check();
  await expect(page.getByRole("checkbox", { name: "Other" })).toBeDisabled();
  for (const topic of ["Mobile", "Design", "English"]) await page.getByRole("checkbox", { name: topic }).uncheck();
  await expect(page.getByRole("checkbox", { name: "Other" })).toBeEnabled();
  await page.getByRole("combobox", { name: "Your time zone" }).click();
  // The list takes a moment to open. Until then the keys go to the button.
  await expect(page.getByRole("option", { selected: true })).toBeFocused();
  await page.keyboard.type("Jayapura");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("combobox", { name: "Your time zone" })).toContainText("Jayapura (UTC+9)");
  await page.getByRole("radio", { name: "Open" }).click();
  await field(page, "Your usual link to the call, if you have one").fill("meet.example.org/me");
  await field(page, "What a student should know before they ask").fill("Bring your query.");

  const visitor = await (await browser.newContext()).newPage();
  const address = `/mentors/${idOf(name)}`;
  expect((await visitor.goto(address))?.status()).toBe(404);
  await save(page).click();
  await expect(saved(page)).toBeVisible();
  await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
  expect((await visitor.goto(address))?.status()).toBe(200);
  await expect(visitor.getByRole("main")).toContainText("Frontend, Backend");
  await expect(visitor.getByRole("main")).toContainText("Jayapura (UTC+9)");
  await expect(visitor.getByRole("heading", { name: "No courses yet" })).toBeVisible();
  expect(await visitor.content()).not.toContain("meet.example.org");

  // It is all there again, and the address of the link got its https.
  await page.reload();
  await expect(field(page, "Languages you speak in a session")).toHaveValue("Indonesian, English");
  await expect(field(page, "Your usual link to the call, if you have one")).toHaveValue("https://meet.example.org/me");
  await expect(page.getByRole("radio", { name: "Open" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Backend" })).toBeChecked();
  await page.getByRole("link", { name: "See what everyone sees" }).first().click();
  await expect(title(page, name)).toBeVisible();

  // An admin suspends it, or takes the role away: gone for everyone else, and it comes back as it was.
  const id = idOf(name);
  run(`UPDATE mentor_profiles SET suspended_at = now() WHERE member_id = '${id}'`);
  expect((await visitor.goto(address))?.status()).toBe(404);
  await page.goto("/my-mentorship/profile");
  await expect(page.getByText("An admin suspended your page.")).toBeVisible();
  await expect(page.getByRole("link", { name: "See what everyone sees" })).toHaveCount(0);
  run(`UPDATE mentor_profiles SET suspended_at = null WHERE member_id = '${id}'`);
  giveRole(name, "student");
  expect((await visitor.goto(address))?.status()).toBe(404);
  giveRole(name, "mentor");
  expect((await visitor.goto(address))?.status()).toBe(200);
  await visitor.context().close();
});

test("what isn't saved isn't lost, and two tabs never overwrite each other", async ({ page }) => {
  test.setTimeout(120_000);
  const name = someone();
  await signInAsNew(page, name);
  giveRole(name, "mentor");
  await page.goto("/my-mentorship/profile");
  await fill(page, "First words");
  await save(page).click();
  await expect(saved(page)).toBeVisible();
  const other = await page.context().newPage();
  await other.goto("/my-mentorship/profile");
  await expect(field(other, "Who you are, in one line")).toHaveValue("First words");

  // A link asks first. They leave anyway, and the page offers the words when they are back.
  await field(page, "Who you are, in one line").fill("Not saved yet");
  await page.getByRole("banner").getByRole("link", { name: "Catalog" }).click();
  await expect(page.getByRole("alertdialog", { name: "Leave without saving?" })).toBeVisible();
  await page.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goBack();
  await expect(page.getByText("You have changes that weren't saved")).toBeVisible();
  await expect(field(page, "Who you are, in one line")).toHaveValue("First words");
  await page.getByRole("button", { name: "Use them" }).click();
  await expect(field(page, "Who you are, in one line")).toHaveValue("Not saved yet");
  await save(page).click();
  await expect(saved(page)).toBeVisible();

  // The other tab still has the first words.
  await field(other, "Who you are, in one line").fill("From the other tab");
  await save(other).click();
  await expect(other.getByText("This was changed somewhere else", { exact: false }).first()).toBeVisible();
  expect(run(`SELECT headline FROM mentor_profiles WHERE member_id = '${idOf(name)}'`).trim()).toBe("Not saved yet");
});

test("of two first saves at the same moment, one is told so", async ({ page }) => {
  const name = someone();
  await signInAsNew(page, name);
  giveRole(name, "mentor");
  // Each request gets a connection of its own to the database, which the quick tests don't have.
  const answers = await page.evaluate(() =>
    Promise.all(
      ["one", "two", "three", "four"].map(async (headline) => {
        const body = { headline, bio: "Me", languages: ["English"], topics: [], timeZone: "UTC", sessionMinutes: 30, meetingUrl: "", bookingNote: "", open: false, revision: 0, save: `the-save-of-${headline}`, by: "hand" };
        const { status } = await fetch("/api/my-mentorship/profile", { method: "PUT", body: JSON.stringify(body) });
        return { headline, status };
      }),
    ),
  );
  expect(answers.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409]);
  expect(run(`SELECT headline FROM mentor_profiles WHERE member_id = '${idOf(name)}'`).trim()).toBe(answers.find(({ status }) => status === 200)!.headline);
});

test("Rina's page starts from what she saved, and only she changes it", async ({ page }) => {
  await signIn(page, "Rina", "/my-mentorship/profile");
  await expect(field(page, "Who you are, in one line")).toHaveValue("Frontend developer, 8 years of CSS");
  await expect(page.getByText("We filled in what you wrote")).toHaveCount(0);
  await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
});

test("a mentor who asked for it starts with what they wrote then", async ({ page }) => {
  const name = someone();
  await signInAsNew(page, name);
  run(`INSERT INTO mentor_applications (member_id, headline, bio, expertise, status, reviewed_at) VALUES ('${idOf(name)}', 'Asked with this', 'And this', 'SQL', 'approved', now())`);
  giveRole(name, "mentor");
  await page.goto("/my-mentorship/profile");
  await expect(page.getByText("We filled in what you wrote when you asked to become a mentor.", { exact: false })).toBeVisible();
  await expect(field(page, "Who you are, in one line")).toHaveValue("Asked with this");
  await field(page, "Languages you speak in a session").fill("Indonesian");
  await save(page).click();
  await expect(saved(page)).toBeVisible();
  await expect(page.getByText("We filled in what you wrote")).toHaveCount(0);
});
