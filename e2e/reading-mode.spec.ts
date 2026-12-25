/** Light and dark: light at first, and whatever someone picks after that. */
import { expect, test, type Page } from "@playwright/test";
import { watchErrors } from "./helpers";

const errors = watchErrors();
const colors = { light: "rgb(255, 255, 255)", dark: "rgb(20, 24, 43)" };
const shows = async (page: Page, mode: "light" | "dark") => {
  await expect(page.locator("body")).toHaveCSS("background-color", colors[mode]);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", mode === "dark" ? "#14182b" : "#ffffff");
};
const button = (page: Page, to: "light" | "dark") => page.getByRole("banner").getByRole("button", { name: `Switch to ${to}` });

// The device asks for dark in every test here, and the site doesn't listen.
test.use({ colorScheme: "dark" });

test("a first visit is light, and a choice stays: on the next page, after a reload and in other tabs", async ({ page, context }) => {
  await page.goto("/");
  await shows(page, "light");
  // Tells the browser extension Dark Reader to leave the page as it is.
  await expect(page.locator('head > meta[name="darkreader-lock"]')).toHaveCount(1);
  await button(page, "dark").click();
  await shows(page, "dark");
  await expect(button(page, "light")).toBeFocused();

  await page.locator("article:visible h3 a").first().click();
  await expect(page.locator('[data-page="course"]')).toBeVisible();
  await shows(page, "dark");
  await page.reload();
  await shows(page, "dark");
  const tab = await context.newPage();
  await tab.goto("/privacy");
  await shows(tab, "dark");

  await button(tab, "light").click();
  await shows(tab, "light");
  // The first tab follows without a reload.
  await shows(page, "light");
  await expect(button(page, "dark")).toBeVisible();
  expect(errors).toEqual([]);
});

test("someone who chose dark never sees a light page first", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mode", "dark"));
  // None of the page's own scripts arrive, so this is how it is drawn before they do.
  await page.route(/\.js(\?|$)/, (route) => route.abort());
  await page.goto("/");
  await shows(page, "dark");
  await expect(page.getByRole("banner").getByRole("button")).toHaveCount(0);
});

test("a page that doesn't exist, which is made in the browser, is dark too for someone who chose dark", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mode", "dark"));
  expect((await page.goto("/courses/999999"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This page doesn't exist" })).toBeVisible();
  await shows(page, "dark");
  expect(errors.filter((error) => !error.includes("404"))).toEqual([]);
});

test("without JavaScript the page is light and has no button that does nothing", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, colorScheme: "dark", baseURL });
  await page.goto("/");
  await expect(page.locator("body")).toHaveCSS("background-color", colors.light);
  await expect(page.getByRole("banner").getByRole("button")).toHaveCount(0);
  await page.close();
});

test("in a browser that keeps nothing for the site, the button still works", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get: () => { throw new DOMException("Not allowed", "SecurityError"); } });
  });
  await page.goto("/");
  await shows(page, "light");
  await button(page, "dark").click();
  await shows(page, "dark");
  await page.locator("article:visible h3 a").first().click();
  await expect(page.locator('[data-page="course"]')).toBeVisible();
  await shows(page, "dark");
  expect(errors).toEqual([]);
});
