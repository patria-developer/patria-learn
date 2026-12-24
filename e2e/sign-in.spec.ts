/**
 * Signing in and out, with the practice server in Google's place. It only makes practice members, and changes the name
 * of one that is its own.
 */
import { expect, test, type Page } from "@playwright/test";
import { isSound, openAccountMenu, signIn, watchErrors } from "./helpers";

const errors = watchErrors();
const button = (page: Page) => page.getByRole("button", { name: "Continue with Google" });
const menu = (page: Page) => page.getByRole("button", { name: /^Account menu for / });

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
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
}

test("a visitor reads without signing in, and is offered to", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Write a course" })).toBeHidden();
  await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
  await expect(button(page)).toBeVisible();
  await isSound(page, errors);
  await button(page).click();
  await expect(page.getByText("This is not Google.")).toBeVisible();
});

test("on a phone the header of a member is one row", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
  await signIn(page, "Rina");
  const place = async (part: ReturnType<Page["locator"]>) => (await part.boundingBox())!;
  const logo = await place(page.getByRole("banner").getByRole("link", { name: "Patria Learn" }));
  await expect(page.getByRole("banner").getByRole("button", { name: "Switch to dark" })).toBeVisible();
  expect((await place(menu(page))).y).toBeLessThan(logo.y + logo.height);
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
  await expect(page.getByRole("banner").getByRole("link", { name: "Write a course" })).toBeVisible();
  await openAccountMenu(page);
  await expect(page.getByRole("menu")).toContainText("Rina");
  await expect(page.getByRole("menuitem")).toHaveText(["My courses", "Sign out"]);
  await page.keyboard.press("Escape");
  await signOut(page);
  await signIn(page, "Admin Sari");
  await openAccountMenu(page);
  await expect(page.getByRole("menuitem")).toHaveText(["My courses", "Admin", "Sign out"]);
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
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  expect(await page.evaluate(() => Object.keys(sessionStorage))).not.toContain("patria:draft");
  expect(await page.evaluate(() => sessionStorage.getItem("someone-else's"))).toBe("stays");
  await page.goBack();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await context.addCookies(cookies);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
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
