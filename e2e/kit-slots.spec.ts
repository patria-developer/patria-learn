/** Picking a free time for a session, tried on the kit page. It needs no database. */
import { expect, test, type Page } from "@playwright/test";
import { watchErrors } from "./helpers";

const errors = watchErrors();
test.afterEach(() => expect(errors).toEqual([]));

/** The first picker of the preview: free times on four days in January and one in March. */
async function openSlots(page: Page) {
  await page.goto("/kit");
  const picker = page.locator("#slot-picker .light");
  return {
    picker,
    day: (name: string) => picker.getByRole("radio", { name: new RegExp(`${name} 2027`) }).first(),
    time: (name: string) => picker.getByRole("radiogroup", { name: /^\w+, \d+ \w+ 2027$/ }).first().getByRole("radio", { name }),
    said: picker.getByRole("status").first(),
    later: picker.getByRole("button", { name: "Later month" }).first(),
    earlier: picker.getByRole("button", { name: "Earlier month" }).first(),
  };
}

test("a time is picked by keyboard: the arrows go through what is free", async ({ page }) => {
  const { day, time, said } = await openSlots(page);
  await expect(day("14 January")).toBeChecked();
  await expect(said).toHaveText("Pick a time.");
  await day("14 January").focus();
  await page.keyboard.press("ArrowRight");
  await expect(day("15 January")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(day("21 January")).toBeChecked();
  // The buttons for the month stand before the days, so the times come next.
  await page.keyboard.press("Tab");
  await expect(time("19:00 to 19:30")).toBeFocused();
  await expect(said).toHaveText("Pick a time.");
  await page.keyboard.press("Space");
  await expect(said).toHaveText("You picked Thursday, 21 January 2027, 19:00 to 19:30.");
  await page.keyboard.press("ArrowDown");
  await expect(said).toHaveText("You picked Thursday, 21 January 2027, 20:00 to 20:30.");
});

test("another day or month to look at doesn't let go of the picked time", async ({ page }) => {
  const { picker, day, time, said, later, earlier } = await openSlots(page);
  const picked = "You picked Friday, 15 January 2027, 08:00 to 08:30.";
  await day("15 January").click();
  await time("08:00 to 08:30").click();
  await expect(said).toHaveText(picked);
  await day("31 January").click();
  await expect(time("09:00 to 09:30")).not.toBeChecked();
  await expect(earlier).toBeDisabled();
  await later.click();
  await expect(picker.getByText("No free times in February 2027.")).toBeVisible();
  // The last month: the button goes off, and the focus goes to the other one.
  await later.press("Enter");
  await expect(later).toBeDisabled();
  await expect(earlier).toBeFocused();
  await expect(said).toHaveText(picked);
  await day("1 March").click();
  await time("11:00 to 11:30").click();
  await expect(said).toHaveText("You picked Monday, 1 March 2027, 11:00 to 11:30.");
});

test("in high contrast the picked day and time can be told from the others", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ forcedColors: "active", baseURL });
  const { day, time } = await openSlots(page);
  await time("19:00 to 19:30").click();
  const line = (one: ReturnType<typeof day>) => one.evaluate((element) => getComputedStyle(element).textDecorationLine);
  expect([await line(day("14 January")), await line(day("15 January")), await line(time("19:00 to 19:30")), await line(time("20:00 to 20:30"))]).toEqual(["underline", "none", "underline", "none"]);
  await page.close();
});
