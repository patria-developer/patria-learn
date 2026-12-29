/**
 * Signing in and out, with the practice server in Google's place. It only makes practice members, and changes the name
 * of one that is its own.
 */
import { expect, test, type Page } from "@playwright/test";
import { courseId, isSound, lessonId, openAccountMenu, signIn, watchErrors } from "./helpers";

const errors = watchErrors();
const button = (page: Page) => page.getByRole("button", { name: "Continue with Google" });
const menu = (page: Page) => page.getByRole("button", { name: /^Account menu for / });
/** "Sign in" in the header: it opens a panel under itself, except on the sign-in page. */
const word = (page: Page) => page.getByRole("banner").locator("summary", { hasText: "Sign in" });
const panel = (page: Page) => page.getByRole("banner").locator("details");
const lesson = () => `/courses/${courseId("Intro to Git")}/${lessonId("Intro to Git", "Undo a mistake")}`;

/** Signs in with the form for another name. `as` is the name the same person had before. */
async function signInAs(page: Page, name: string, as = "") {
  await page.goto("/sign-in");
  await button(page).click();
  await page.getByLabel("Another name").fill(name);
  await page.getByLabel(/name you had before/).fill(as);
  await page.getByRole("button", { name: "Sign in with this name" }).click();
  await expect(page.getByRole("button", { name: `Account menu for ${name}` })).toBeVisible();
}

async function signOut(page: Page) {
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(word(page)).toBeVisible();
}

test("a visitor reads without signing in, and is offered to", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Write a course" })).toBeHidden();
  await expect(page.getByRole("banner").getByRole("navigation", { name: "Site" }).getByRole("link")).toHaveText(["Catalog"]);
  await expect(button(page)).toBeHidden();
  await word(page).click();
  await expect(button(page)).toBeVisible();
  await expect(panel(page)).toContainText("Your email addressOnly for signing in. It is never shown.");
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await isSound(page, errors);
  await button(page).click();
  await expect(page.getByText("This is not Google.")).toBeVisible();
});

test("signing in from the panel on a lesson leads back to that lesson, signed in", async ({ page }) => {
  await page.goto(lesson());
  const address = page.url();
  await word(page).click();
  await button(page).click();
  await page.getByRole("button", { name: "Rina", exact: true }).click();
  await expect(menu(page)).toBeVisible();
  await expect(page).toHaveURL(address);
  await expect(page.getByRole("heading", { level: 1, name: "Undo a mistake" })).toBeVisible();
});

test("the sign-in panel closes with Escape, a press outside and the focus going elsewhere", async ({ page }) => {
  // Once the light/dark button is there, the page's script works.
  await page.goto(lesson());
  await expect(page.getByRole("button", { name: "Switch to dark" })).toBeVisible();
  await word(page).press("Enter");
  await expect(button(page)).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(button(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button(page)).toBeHidden();
  await expect(word(page)).toBeFocused();
  await word(page).click();
  await panel(page).getByText("What the site keeps from Google").click();
  await expect(button(page)).toBeVisible();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(button(page)).toBeHidden();
  await word(page).click();
  await button(page).focus();
  await page.keyboard.press("Tab");
  await expect(button(page)).toBeHidden();
});

test("without JavaScript the panel opens and its button leads to Google and back", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  await page.goto(lesson());
  const address = page.url();
  await word(page).click();
  await button(page).click();
  await page.getByRole("button", { name: "Rina", exact: true }).click();
  await expect(page).toHaveURL(address);
  // The menu needs JavaScript, its button is there all the same.
  await expect(menu(page)).toBeVisible();
  await page.close();
});

test("a slash puts the cursor in the search box, on any page", async ({ page }) => {
  await page.goto(lesson());
  const box = page.getByRole("searchbox", { name: "Search courses and lessons" });
  await expect(page.locator("header kbd")).toBeVisible();
  await page.keyboard.press("/");
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("");
  await page.keyboard.type("a/b");
  await expect(box).toHaveValue("a/b");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/\?q=a%2Fb$/);
});

test("on a phone the header of a member is two rows, and \"Write a course\" is in the menu", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
  await signIn(page, "Rina");
  const place = async (part: ReturnType<Page["locator"]>) => (await part.boundingBox())!;
  const logo = await place(page.getByRole("banner").getByRole("link", { name: "Patria Learn" }));
  await expect(page.getByRole("banner").getByRole("button", { name: "Switch to dark" })).toBeVisible();
  expect((await place(menu(page))).y).toBeLessThan(logo.y + logo.height);
  expect((await place(page.getByRole("searchbox"))).y).toBeGreaterThanOrEqual(logo.y + logo.height);
  await expect(page.getByRole("banner").getByRole("link", { name: "Write a course" })).toBeHidden();
  await openAccountMenu(page);
  await expect(page.getByRole("menuitem")).toHaveText(["My learning", "My courses", "My mentor page", "Write a course", "Sign out"]);
  await page.close();
});

test("signing in leads to where the visitor wanted to go, and the session is kept from scripts", async ({ page, context }) => {
  await signIn(page, "Rina", "/kit");
  await expect(page).toHaveURL(/\/kit$/);
  const session = (await context.cookies()).find((cookie) => cookie.name.endsWith(".session_token"))!;
  expect(session).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  expect((session.expires - Date.now() / 1000) / 86_400).toBeCloseTo(30, 1);
  // Someone who is signed in has no use for the sign-in page.
  await page.goto("/sign-in?next=/kit");
  await expect(page).toHaveURL(/\/kit$/);
  await page.goto("/sign-in?next=//evil.example");
  await expect(page).toHaveURL(new URL("/", page.url()).href);
});

test("the header of a member, and of an admin", async ({ page }) => {
  await signIn(page, "Rina");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Write a course" })).toBeVisible();
  await expect(header.getByRole("navigation", { name: "Site" }).getByRole("link")).toHaveText(["Catalog", "My learning", "My courses"]);
  // Both of these pages have their own button for it.
  for (const path of ["/my-courses", "/my-courses/new"]) {
    await page.goto(path);
    await expect(header.getByRole("link", { name: "Write a course" }), path).toHaveCount(0);
  }
  await page.goto("/");
  await openAccountMenu(page);
  await expect(page.getByRole("menu")).toContainText("Rina");
  await expect(page.getByRole("menuitem")).toHaveText(["My learning", "My courses", "My mentor page", "Sign out"]);
  await page.keyboard.press("Escape");
  await signOut(page);
  await signIn(page, "Admin Sari");
  await openAccountMenu(page);
  await expect(page.getByRole("menuitem")).toHaveText(["My learning", "Admin", "Sign out"]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await isSound(page, errors);
});

test("the browser is never given an email address", async ({ page }) => {
  const seen: string[] = [];
  page.on("response", (response) => void response.text().then((text) => seen.push(text), () => {}));
  await signIn(page, "Rina");
  await page.goto("/kit");
  await page.goto("/");
  await openAccountMenu(page);
  await page.waitForLoadState("networkidle");
  seen.push(await page.content());
  expect(seen.length).toBeGreaterThan(3);
  expect(seen.filter((text) => /@practice\.example/.test(text))).toEqual([]);
  for (const path of ["get-session", "list-sessions", "update-user", "link-social", "sign-in/social", "sign-out"]) {
    for (const method of ["GET", "POST"]) {
      expect((await page.request.fetch(`/api/auth/${path}`, { method, headers: { origin: new URL(page.url()).origin } })).status()).toBe(404);
    }
  }
});

test("signing out ends the session, also for a copy of its cookie, and forgets what the tab kept", async ({ page, context }) => {
  await signIn(page, "Rina", "/kit");
  const cookies = await context.cookies();
  await page.evaluate(() => {
    sessionStorage.setItem("patria:draft", "unsaved words");
    sessionStorage.setItem("someone-else's", "stays");
  });
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  // The tab keeps something, so it asks first.
  await page.getByRole("alertdialog").getByRole("button", { name: "Sign out" }).click();
  await expect(word(page)).toBeVisible();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  expect(await page.evaluate(() => Object.keys(sessionStorage))).not.toContain("patria:draft");
  expect(await page.evaluate(() => sessionStorage.getItem("someone-else's"))).toBe("stays");
  await page.goBack();
  await expect(word(page)).toBeVisible();
  await context.addCookies(cookies);
  await page.goto("/");
  await expect(word(page)).toBeVisible();
});

test("a changed name is followed at the next sign-in", async ({ page }) => {
  await signInAs(page, "Nadia Test", "Nadia Test");
  await signOut(page);
  await signInAs(page, "Nadia Renamed", "Nadia Test");
});

test("cancelling says so", async ({ page }) => {
  await page.goto("/sign-in?next=/kit");
  await button(page).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("main")).toContainText("You cancelled");
  await isSound(page, errors);
  // Where the visitor wanted to go is still kept.
  await button(page).click();
  await page.getByRole("button", { name: "Dimas" }).click();
  await expect(page).toHaveURL(/\/kit$/);
});

test("an unverified email doesn't get in, and is told why", async ({ page }) => {
  await page.goto("/sign-in");
  await button(page).click();
  await page.getByRole("button", { name: "Tono" }).click();
  await expect(page.getByRole("main")).toContainText("hasn't verified the email address");
  await expect(menu(page)).toBeHidden();
  await isSound(page, errors);
});

test("words from the address are never shown", async ({ page }) => {
  await page.goto("/sign-in?error=unreachable");
  await expect(page.getByRole("main")).toContainText("Google can't be reached right now");
  await page.goto("/sign-in?error=__proto__&error_description=Call+this+number");
  await expect(page.getByRole("main")).toContainText("Signing in didn't work. Try again.");
  await expect(page.locator("body")).not.toContainText("Call this number");
});

test("opened at another address, the button first goes to the site's own", async ({ page, baseURL }) => {
  const other = baseURL!.replace("127.0.0.1", "localhost");
  test.skip(other === baseURL, "The site is at a name already");
  await page.goto(`${other}/sign-in?next=/kit`);
  await button(page).click();
  await expect(page).toHaveURL(`${baseURL}/sign-in?next=%2Fkit`);
});

test("another site can't start a sign-in or end one", async ({ page }) => {
  await page.goto("/sign-in");
  const fields = await page.locator("form input").evaluateAll((inputs) => Object.fromEntries(inputs.map((input) => [(input as HTMLInputElement).name, (input as HTMLInputElement).value])));
  const answer = await page.request.post("/sign-in", { multipart: fields, headers: { origin: "https://evil.example" }, maxRedirects: 0 });
  expect(answer.status()).toBeGreaterThanOrEqual(400);
  expect(answer.headers()["location"]).toBeUndefined();
  expect(answer.headers()["set-cookie"]).toBeUndefined();
});
