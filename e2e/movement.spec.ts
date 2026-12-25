import { expect, test, type Page } from "@playwright/test";
import { watchErrors } from "./helpers";

const errors = watchErrors();

/** Notes, for each view transition the page starts, what the style sheet let move. */
const watch = (page: Page) =>
  page.addInitScript(() => {
    const moves: string[][] = [];
    const start = document.startViewTransition.bind(document);
    Object.assign(window, { moves });
    document.startViewTransition = (update) => {
      const transition = start(update);
      // Only the style sheet's own: React also hides the unchanged page behind the fade, with animations of its own.
      void transition.ready.then(() => moves.push(document.getAnimations().flatMap((animation) => (animation instanceof CSSAnimation && (animation.effect as KeyframeEffect).pseudoElement) || [])));
      return transition;
    };
  });
const moves = (page: Page) => page.evaluate(() => (window as unknown as { moves: string[][] }).moves);
const course = (page: Page) => page.locator("main").getByRole("link", { name: "Intro to Git", exact: true }).first();

test("a link to another page fades it in, with the header and footer standing by name", async ({ page }) => {
  await watch(page);
  await page.goto("/");
  for (const [part, name] of [["body > header", "site-header"], ["body > footer", "site-footer"]] as const) await expect(page.locator(part)).toHaveCSS("view-transition-name", name);
  await course(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Intro to Git" })).toBeVisible();
  await expect.poll(async () => (await moves(page)).length).toBe(1);
  expect((await moves(page))[0]).toEqual(expect.arrayContaining(["::view-transition-group(site-header)", "::view-transition-group(site-footer)"]));
  expect(errors).toEqual([]);
});

test("nothing moves for someone who turned movement off", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await watch(page);
  await page.goto("/");
  await course(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Intro to Git" })).toBeVisible();
  await expect.poll(async () => (await moves(page)).length).toBe(1);
  expect((await moves(page))[0]).toEqual([]);
  expect(errors).toEqual([]);
});

test("a dialog's button keeps its width and the focus while it sends, and the focus goes back after", async ({ page }) => {
  await page.goto("/kit");
  const open = page.getByRole("button", { name: "Delete course" }).and(page.locator("[aria-haspopup=dialog]")).first();
  await open.click();
  const dialog = page.getByRole("alertdialog", { name: "Delete this course?" });
  const confirm = dialog.getByRole("button", { name: /^Delet/ });
  await expect(confirm).toHaveAccessibleName("Delete");
  // It rises as it opens: measure once it stands.
  await expect.poll(() => dialog.evaluate((element) => element.getAnimations().length)).toBe(0);
  const width = (await confirm.boundingBox())!.width;
  await confirm.focus();
  await page.keyboard.press("Enter");
  await expect(confirm).toHaveAccessibleName("Deleting");
  await expect(confirm).toHaveAttribute("aria-busy", "true");
  await expect(confirm).toBeFocused();
  expect((await confirm.boundingBox())!.width).toBe(width);
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
});
