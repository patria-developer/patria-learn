/** For someone who set larger letters in the browser: all text grows, and nothing gets wider than the screen. */
import { expect, test } from "@playwright/test";
import { courseId, isSound, lessonId, watchErrors } from "./helpers";

// Twice the usual 16. As the setting of the browser, because phone and PC layouts look at that one.
test.use({ launchOptions: { args: ["--blink-settings=defaultFontSize=32"] } });
const errors = watchErrors();

const long = "A very long title that keeps going to see what a card, a page header and a breadcrumb do with it, including a word like Pneumonoultramicroscopicsilicovolcanoconiosisantidisestablishmentarianism";
const pages: [string, () => string][] = [
  ["the catalog", () => "/"],
  ["a course", () => `/courses/${courseId(long)}`],
  ["a lesson", () => `/courses/${courseId(long)}/${lessonId(long, "Step 90 of many")}`],
  ["the sign-in page", () => "/sign-in"],
  ["every part of the kit", () => "/kit"],
];

for (const [name, path] of pages) {
  test(`with larger letters, all text grows: ${name}`, async ({ page }) => {
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(path());
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe("32px");
      const small = await page.evaluate(() => {
        const found: string[] = [];
        const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (texts.nextNode()) {
          const { parentElement: element, textContent } = texts.currentNode;
          // The picture for link previews has a fixed size.
          if (!element?.checkVisibility() || !textContent?.trim() || element.closest("[data-share]")) continue;
          // The smallest letters of the site are 12.5 px.
          if (parseFloat(getComputedStyle(element).fontSize) < 24) found.push(textContent.trim().slice(0, 40));
        }
        return found;
      });
      expect(small).toEqual([]);
      if (name === "every part of the kit") expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      else await isSound(page, errors);
    }
  });
}

test("with larger letters, the boxes around text grow too", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // A list of courses: a shelf doesn't say the topic on its cards again.
  await page.goto("/?sort=title");
  // The topic isn't cut off, though the level next to it is as long.
  const topics = await page.locator("article bdi").filter({ hasText: /^(Frontend|Backend|Mobile|Design|English|Other)$/ }).evaluateAll((all) => all.map((one) => [one.scrollWidth, one.clientWidth]));
  expect(topics.length).toBeGreaterThan(3);
  for (const [words, box] of topics) expect(words).toBeLessThanOrEqual(box!);
  // A chapter's title is more than a column of a few letters.
  await page.goto("/kit");
  for (const title of await page.locator("h3 button[aria-expanded]").all()) expect((await title.boundingBox())!.width).toBeGreaterThan(150);
  // The list beside a lesson. At this size it's only there on a wide screen.
  await page.setViewportSize({ width: 1700, height: 900 });
  await page.goto(`/courses/${courseId(long)}/${lessonId(long, "Step 90 of many")}`);
  expect((await page.getByRole("region", { name: "All lessons" }).boundingBox())!.width).toBeGreaterThan(500);
});

test("a list deep inside others stays on the screen, and can be read", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/kit");
  const deepest = page.getByText("A list with 0 inside").first();
  const { left, right } = await deepest.evaluate((element) => element.getBoundingClientRect().toJSON());
  expect(left).toBeGreaterThan(0);
  expect(right).toBeLessThanOrEqual(320);
  expect(right - left).toBeGreaterThan(80);
});
