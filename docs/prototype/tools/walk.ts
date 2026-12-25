/**
 * Walks the five journeys on today's site as the person who takes them, counts presses and waits, and takes a picture
 * of the window at each step. It makes one course as "Audit Walker", has Admin Sari take only that one off, and
 * deletes it at the end. `bun docs/prototype/tools/walk.ts [desk|phone|wide] [light|dark]`
 * Writes shots/walk/<width>-<mode>/NN-step.jpg and shots/walk-<width>-<mode>.json.
 */
import type { Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { close, open, shoot, shots, signIn, type Mode, type Width } from "./lib";

const width = (process.argv[2] ?? "desk") as Width;
const mode = (process.argv[3] ?? "light") as Mode;
const dir = `walk/${width}-${mode}`;
const log: { journey: string; step: string; presses: number; typed: number; ms?: number; url: string; note?: string; shot: string }[] = [];
let journey = "";
let presses = 0;
let typed = 0;
let n = 0;

/** What moves on the page right now: every transition and animation that takes time. */
const moving = (page: Page) =>
  page.evaluate(() => {
    const found = new Map<string, string>();
    for (const el of document.body.querySelectorAll("*")) {
      const style = getComputedStyle(el);
      const eg = `${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 24)}"`;
      if (style.transitionDuration.split(",").some((d) => parseFloat(d) > 0)) found.set(`transition ${style.transitionProperty.slice(0, 60)} ${style.transitionDuration} ${style.transitionTimingFunction}`, eg);
      if (style.animationName !== "none") found.set(`animation ${style.animationName} ${style.animationDuration}`, eg);
    }
    return [...found].map(([what, eg]) => `${what} — ${eg}`);
  });

const motion = new Map<string, Set<string>>();
async function step(page: Page, name: string, act?: () => Promise<void>, note?: string) {
  const before = { presses, typed };
  const start = performance.now();
  let failed: string | undefined;
  try {
    await act?.();
    await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(350);
  } catch (error) {
    failed = String(error).split("\n")[0];
  }
  const ms = Math.round(performance.now() - start) - 350;
  n++;
  const shot = `${dir}/${String(n).padStart(2, "0")}-${name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.jpg`;
  await shoot(page, shot, false);
  for (const each of await moving(page).catch(() => [])) (motion.get(each) ?? motion.set(each, new Set()).get(each)!).add(name);
  log.push({ journey, step: name, presses: presses - before.presses, typed: typed - before.typed, ms: act ? ms : undefined, url: new URL(page.url()).pathname + new URL(page.url()).search, note: failed ? `FAILED: ${failed}` : note, shot });
  console.log(`${journey} | ${name} | ${presses - before.presses} presses, ${typed - before.typed} typed | ${ms} ms | ${page.url()}${failed ? ` | FAILED ${failed}` : ""}`);
}
const press = async (target: ReturnType<Page["locator"]>) => {
  presses++;
  await target.first().click({ timeout: 8_000 });
};
const type = async (target: ReturnType<Page["locator"]>, text: string) => {
  typed++;
  await target.first().fill(text, { timeout: 8_000 });
};
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });

// ---------- 1. A reader finds a course and reads two lessons ----------
journey = "reader";
{
  const context = await open(width, mode, undefined, true);
  const page = await context.newPage();
  await step(page, "catalog", () => page.goto("/").then(() => {}));
  await step(page, "pick topic", async () => {
    // Beside the page on a wide screen, a row to swipe elsewhere.
    const beside = page.getByRole("navigation", { name: "Topics" }).getByRole("link", { name: /^Backend/ });
    await press((await beside.first().isVisible().catch(() => false)) ? beside : link(page, /^Backend/));
  });
  await step(page, "pick level", () => press(link(page, /^Beginner/)));
  await step(page, "open course", () => press(link(page, "Intro to Git")));
  await step(page, "start course", () => press(link(page, /Start course/)));
  await step(page, "next lesson", () => press(link(page, /^Next:/)));
  await step(page, "bottom of lesson", () => page.keyboard.press("End"));
  await step(page, "next lesson again", () => press(link(page, /^Next:/)));
  await step(page, "last lesson", async () => {
    await press(link(page, /^Next:/));
    await press(link(page, /^Next:/));
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("End");
  }, "What does the end of a course offer?");
  await step(page, "search", async () => {
    await page.goto("/");
    await type(page.getByRole("searchbox").or(page.getByPlaceholder("Search courses")), "git");
    presses++;
    await page.keyboard.press("Enter");
  });
  await step(page, "switch to dark or light", () => press(page.locator("header button").first()));
  await context.close();
}

// ---------- 2. Someone opens a shared link to a lesson ----------
journey = "shared link";
{
  const context = await open(width, mode, undefined, true);
  const page = await context.newPage();
  await step(page, "lands on lesson", () => page.goto("/courses/39-intro-to-git/93-branches").then(() => {}), "What tells them where they are, who wrote it, and what else is here?");
  await step(page, "opens lesson list", async () => {
    const all = page.getByText("All lessons");
    if (await all.isVisible().catch(() => false)) await press(all);
  });
  await step(page, "to the course", () => press(page.getByRole("navigation", { name: /breadcrumb/i }).getByRole("link", { name: "Intro to Git" })));
  await step(page, "to the catalog", () => press(link(page, "Catalog")));
  await context.close();
}

// ---------- 3. A member writes a first course ----------
journey = "first course";
const who = `Audit Walker`;
let mine = "";
{
  const context = await open(width, mode, undefined, true);
  const page = await context.newPage();
  await step(page, "catalog as nobody", () => page.goto("/").then(() => {}), "Is there a way in for someone who wants to write?");
  await step(page, "sign-in page", () => press(link(page, "Sign in")));
  await step(page, "google", () => press(button(page, "Continue with Google")));
  await step(page, "signed in", async () => {
    await type(page.getByLabel("Another name"), who);
    await press(button(page, "Sign in with this name"));
    await page.waitForURL((url) => url.port === "4100");
  }, "Where does a new member land, and does it say what to do?");
  await step(page, "my courses, empty", async () => {
    await press(page.locator('[aria-label^="Account menu for "]'));
    await press(page.getByRole("menuitem", { name: "My courses" }));
  });
  await step(page, "new course form", () => press(link(page, "Write a course")));
  await step(page, "create with nothing filled", () => press(button(page, "Create course")), "What does the form say?");
  await step(page, "new course filled", async () => {
    await type(page.getByLabel("Title"), "Audit walk: a first course");
    await type(page.getByLabel("Short description"), "Made by the audit script. It is deleted at the end.");
    await press(page.getByRole("combobox", { name: "Topic" }));
    await page.waitForTimeout(250);
    await shoot(page, `${dir}/topic-list-open.jpg`, false);
    await press(page.getByRole("option", { name: "Other" }));
  });
  await step(page, "course page, empty", async () => {
    await press(button(page, "Create course"));
    await page.waitForURL(/\/my-courses\/\d+$/);
  }, "Is the next step clear?");
  mine = new URL(page.url()).pathname;
  await step(page, "try publish too early", async () => {
    const publish = button(page, "Publish");
    if (await publish.first().isEnabled().catch(() => false)) await press(publish);
  });
  await step(page, "add chapter", async () => {
    await type(page.getByPlaceholder("Chapter title"), "Getting started");
    await press(button(page, "Add chapter"));
  });
  await step(page, "add lesson", async () => {
    await type(page.getByPlaceholder("Lesson title"), "The first lesson");
    await press(button(page, "Add lesson"));
  });
  await step(page, "lesson editor", async () => {
    await press(link(page, "The first lesson"));
    await page.waitForURL(/\/my-courses\/\d+\/\d+$/);
  });
  await step(page, "typing", async () => {
    typed++;
    await page.locator('[contenteditable="true"]').first().click();
    await page.keyboard.type("This lesson was typed by the audit script. ");
  }, "What says it is being saved?");
  await step(page, "slash menu", async () => {
    await page.keyboard.press("Enter");
    await page.keyboard.type("/");
    await page.waitForTimeout(400);
  });
  await step(page, "saved", async () => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("Backspace");
    await page.getByText("Saved", { exact: true }).first().waitFor({ timeout: 10_000 });
  });
  await step(page, "back to the course", () => press(link(page, /Back to the course/)));
  await step(page, "publish asks", () => press(button(page, "Publish")));
  await step(page, "published", async () => {
    const sure = page.getByRole("dialog").getByRole("button", { name: /Publish/ }).or(page.getByRole("alertdialog").getByRole("button", { name: /Publish/ }));
    if (await sure.first().isVisible().catch(() => false)) await press(sure);
    await page.getByText("Published", { exact: true }).first().waitFor({ timeout: 10_000 });
  }, "What happens right after publishing? Is there a link to share?");

  // ---------- 4. The author changes a published course ----------
  journey = "change published";
  await step(page, "my courses with one", () => page.goto("/my-courses").then(() => {}));
  await step(page, "open it", () => press(link(page, "Audit walk: a first course")));
  await step(page, "change the title", () => type(page.getByLabel("Title"), "Audit walk: a first course, changed"), "Published courses save by hand.");
  await step(page, "leave without saving", () => press(link(page, "My courses")), "Does it ask?");
  await step(page, "stay", async () => {
    const stay = page.getByRole("button", { name: /Stay|Keep|Cancel/ });
    if (await stay.first().isVisible().catch(() => false)) await press(stay);
  });
  await step(page, "save changes", async () => {
    await press(button(page, "Save changes"));
    await page.getByText("Saved", { exact: true }).first().waitFor({ timeout: 10_000 });
  });
  await step(page, "as readers see it", () => press(link(page, /See it as readers do/)));
  await context.storageState({ path: join(shots, "walker-state.json") });
  await context.close();
}

// ---------- 5. An admin takes it off ----------
journey = "admin";
{
  const context = await open(width, mode, await signIn("Admin Sari"), true);
  const page = await context.newPage();
  await step(page, "catalog as admin", () => page.goto("/").then(() => {}), "How does an admin get to the admin page?");
  await step(page, "account menu", () => press(page.locator('[aria-label^="Account menu for "]')));
  await step(page, "admin page", () => press(page.getByRole("menuitem", { name: /Admin/ })));
  await step(page, "search the course", async () => {
    await type(page.getByPlaceholder("Search title or author"), "Audit walk");
    presses++;
    await page.keyboard.press("Enter");
  });
  await step(page, "unpublish asks", () => press(page.getByRole("listitem").filter({ hasText: "Audit walk" }).getByRole("button", { name: "Unpublish" })));
  await step(page, "taken off", async () => {
    await press(page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: "Unpublish" }));
    await page.waitForTimeout(1200);
  }, "What confirms it?");
  await context.close();
}

// ---------- The author meets it, then cleans up ----------
journey = "author after";
{
  const context = await open(width, mode, JSON.parse(await Bun.file(join(shots, "walker-state.json")).text()), true);
  const page = await context.newPage();
  await step(page, "author sees taken off", () => page.goto(mine).then(() => {}), "Does the author learn why, and what to do?");
  await step(page, "delete asks", async () => {
    await page.keyboard.press("End");
    await press(button(page, "Delete course"));
  });
  await step(page, "deleted", async () => {
    await press(page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: "Delete course" }));
    await page.waitForURL(/\/my-courses$/, { timeout: 10_000 });
  });
  await step(page, "open deleted course", () => page.goto(mine).then(() => {}), "A course that is gone.");
  await context.close();
}

writeFileSync(join(shots, `walk-${width}-${mode}.json`), JSON.stringify({ log, motion: [...motion].map(([what, where]) => ({ what, steps: where.size })) }, null, 1));
console.log("\nMovement seen:");
for (const [what, where] of motion) console.log(`  ${where.size} steps: ${what}`);
const sums = new Map<string, { presses: number; typed: number; pages: Set<string> }>();
for (const each of log) {
  const sum = sums.get(each.journey) ?? sums.set(each.journey, { presses: 0, typed: 0, pages: new Set() }).get(each.journey)!;
  sum.presses += each.presses;
  sum.typed += each.typed;
  sum.pages.add(each.url);
}
console.log("\nPer journey:");
for (const [name, sum] of sums) console.log(`  ${name}: ${sum.presses} presses, ${sum.typed} fields typed, ${sum.pages.size} addresses`);
await close();
