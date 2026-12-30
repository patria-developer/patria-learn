/** The editor for a mentor's hours and the list to search in, tried on the kit page. It needs no database. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { watchErrors } from "./helpers";

const errors = watchErrors();
test.afterEach(() => expect(errors).toEqual([]));

/** The first editor of the preview: Monday has hours, Tuesday hasn't, and Wednesday has two problems. */
async function openSchedule(page: Page) {
  await page.goto("/kit");
  const editor = page.locator("#schedule-editor .light");
  return {
    editor,
    add: (day: string) => editor.getByRole("button", { name: `Add hours on ${day}`, exact: true }).first(),
    hours: (day: string) => editor.getByRole("group", { name: new RegExp(`^${day}, \\d\\d:`) }),
    date: editor.getByLabel("A day that differs").first(),
  };
}

test("hours are added, moved and deleted by keyboard, and the focus is never lost", async ({ page }) => {
  const { add, hours } = await openSchedule(page);
  await add("Tuesday").focus();
  await page.keyboard.press("Enter");
  // The hours of the day before it, to start with.
  const range = hours("Tuesday");
  await expect(range).toHaveAccessibleName("Tuesday, 19:00 to 21:00");
  await expect(range.getByRole("combobox", { name: "From" })).toBeFocused();

  // Another start keeps the length.
  await page.keyboard.press("Enter");
  await page.getByRole("option", { name: "08:00" }).press("Enter");
  await expect(range).toHaveAccessibleName("Tuesday, 08:00 to 10:00");
  await range.getByRole("combobox", { name: "Until" }).press("Enter");
  // Nothing before the start is offered.
  await expect(page.getByRole("listbox").getByRole("option").first()).toHaveText("08:15");
  await page.getByRole("option", { name: "24:00" }).press("Enter");
  await expect(range).toHaveAccessibleName("Tuesday, 08:00 to 24:00");

  await range.getByRole("button", { name: "Delete Tuesday, 08:00 to 24:00" }).press("Enter");
  await expect(range).toHaveCount(0);
  await expect(add("Tuesday")).toBeFocused();
});

test("hours say what is wrong with them, and stop saying it", async ({ page }) => {
  const { editor, hours } = await openSchedule(page);
  const [overlaps, short] = [hours("Wednesday").nth(1), hours("Wednesday").nth(2)];
  await expect(overlaps.getByRole("combobox", { name: "From" })).toHaveAccessibleDescription("This overlaps 09:00 to 11:00.");
  await expect(short.getByRole("alert")).toHaveText("Too short for a session of 45 minutes.");
  await editor.getByRole("combobox", { name: "Length of a session" }).first().click();
  await page.getByRole("option", { name: "30 minutes" }).click();
  await expect(short.getByRole("alert")).toHaveCount(0);
  await overlaps.getByRole("combobox", { name: "From" }).click();
  await page.getByRole("option", { name: "11:00" }).click();
  await expect(overlaps).toHaveAccessibleName("Wednesday, 11:00 to 12:30");
  await expect(overlaps.getByRole("alert")).toHaveCount(0);
});

test("a day that differs goes to its place in the list, once, and not in the past", async ({ page }) => {
  const { editor, add, date } = await openSchedule(page);
  await editor.getByRole("button", { name: "Add day" }).first().click();
  await expect(date).toHaveAccessibleDescription("Pick a day first.");
  await expect(date).toBeFocused();
  for (const [day, problem] of [["2027-01-14", "That day is already in the list."], ["2027-01-03", "That day is over."]] as const) {
    await date.fill(day);
    await expect(date).toHaveAccessibleDescription("");
    await date.press("Enter");
    await expect(date).toHaveAccessibleDescription(problem);
  }
  await date.fill("2027-02-01");
  await date.press("Enter");
  await expect(editor.getByRole("heading", { level: 3 }).filter({ hasText: "2027" })).toHaveText(["Thursday, 14 January 2027", "Monday, 1 February 2027", "Wednesday, 29 September 2027", "Thursday, 14 January 2027"]);
  await expect(add("Monday, 1 February 2027")).toBeFocused();
  await expect(date).toHaveValue("");
  await editor.getByRole("button", { name: "Delete Monday, 1 February 2027" }).click();
  await expect(editor.getByRole("button", { name: "Add day" }).first()).toBeFocused();
});

test("a time zone is found by its country, and an open list is readable by everyone", async ({ page }) => {
  await page.goto("/kit");
  const select = page.locator("#search-select .light").getByRole("combobox", { name: "Time zone", exact: true });
  await expect(select).toHaveText("Choose one");
  await select.press("Enter");
  const box = page.getByRole("combobox", { name: "Find a time zone" });
  await expect(box).toBeFocused();
  await box.fill("indonesia");
  await expect(page.getByRole("listbox").getByRole("option")).toHaveText(["Jakarta (UTC+7)", "Makassar (UTC+8)", "Jayapura (UTC+9)"]);
  const { violations } = await new AxeBuilder({ page }).include("#search-select").analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(", ")}`)).toEqual([]);
  await box.fill("qq");
  await expect(page.getByText("Nothing found. Try fewer letters.")).toBeVisible();
  await box.fill("wita");
  await box.press("Enter");
  await expect(select).toHaveText("Makassar (UTC+8)");
  await expect(select).toBeFocused();
});

test("a time stays on one line on the narrowest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { hours } = await openSchedule(page);
  for (const time of await hours("Wednesday").getByRole("combobox").all()) {
    expect(await time.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
    expect((await time.boundingBox())!.height).toBeLessThan(48);
  }
});
