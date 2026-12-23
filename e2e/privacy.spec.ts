import { expect, test } from "@playwright/test";
import { isSound, watchErrors } from "./helpers";

const errors = watchErrors();

test("the footer leads to the privacy page, which fits every screen", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveTitle("Privacy · Patria Learn");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Who to ask" })).toBeVisible();
  await isSound(page, errors);
});
