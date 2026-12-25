/**
 * Uses each direction the way a person would and says what it found: search and Back, a search for a topic's name,
 * a filter with nothing in it, the last lesson, and how many corner shapes a page draws.
 * `bun docs/prototype/tools/try-directions.ts` ends with "all as expected" or the list of what wasn't.
 */
import type { Page } from "playwright";
import { close, docs, open } from "./lib";

const wrong: string[] = [];
const expect = (ok: boolean, what: string) => { console.log(`${ok ? "ok " : "NOT"} ${what}`); if (!ok) wrong.push(what); };
const courses = (page: Page) => page.evaluate(() => new Set([...document.querySelectorAll('main a[href*="lesson.html"]')].filter((a) => a.checkVisibility()).map((a) => a.textContent)).size);
const corners = (page: Page) => page.evaluate(() => { const seen = new Set<string>(); for (const el of document.body.querySelectorAll("*")) { if (!el.checkVisibility()) continue; const r = getComputedStyle(el).borderRadius; if (r && r !== "0px") seen.add(r); } return [...seen]; });

for (const d of ["a", "b", "c"]) {
  const context = await open("desk", "light");
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const base = `${docs}/prototype/directions/${d}`;
  await page.goto(`${docs}/prototype/directions.html`);
  await page.goto(`${base}/catalog.html`, { waitUntil: "networkidle" });
  const all = await courses(page);
  const box = page.getByRole("searchbox").or(page.getByPlaceholder("Search courses")).first();
  // Search, then Back: still the catalog, the whole list again, the box empty.
  await box.click();
  await page.keyboard.type("git", { delay: 60 });
  await page.waitForTimeout(500);
  const found = await courses(page);
  expect(found > 0 && found < all && page.url().includes("q=git"), `${d}: typing "git" narrows ${all} to ${found} and the address says q=git`);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  await page.goBack();
  await page.waitForTimeout(500);
  expect(page.url().endsWith("catalog.html") && (await courses(page)) === all && (await box.inputValue()) === "", `${d}: after Enter, one Back shows the whole catalog again with an empty box (at ${page.url().split("/").pop()}, ${await courses(page)} courses, box "${await box.inputValue()}")`);
  await page.goForward();
  await page.waitForTimeout(400);
  expect(page.url().includes("q=git") && (await courses(page)) === found, `${d}: Forward brings the search back`);
  // A topic's name and two words.
  for (const [words, least] of [["backend", 4], ["git github", 1], ["rina beginner", 1]] as const) {
    await page.goto(`${base}/catalog.html?q=${encodeURIComponent(words)}`, { waitUntil: "networkidle" });
    const n = await courses(page);
    expect(n >= least, `${d}: "${words}" finds ${n} (at least ${least})`);
  }
  // A filter with nothing in it still leaves a way to change it.
  await page.goto(`${base}/catalog.html?topic=Frontend&level=advanced`, { waitUntil: "networkidle" });
  const ways = await page.evaluate(() => [...document.querySelectorAll("a, button, select")].filter((el) => el.checkVisibility() && /Advanced|All levels|Clear|Show all/.test(el.textContent ?? "")).length);
  expect((await courses(page)) === 0 && ways > 0, `${d}: Frontend and Advanced shows no course and ${ways} ways to change it`);
  await page.goto(`${base}/catalog.html?topic=Mobile`, { waitUntil: "networkidle" });
  const says = await page.evaluate(() => (document.querySelector("main") ?? document.body).innerText.replace(/\s+/g, " "));
  expect(/No Mobile course|Nobody has written a Mobile|Mobile.*0|0.*Mobile/.test(says) && (await courses(page)) === 0, `${d}: Mobile shows no course and says so${d === "c" ? (/Write the first one/.test(says) ? ", with the invitation" : " BUT the invitation is gone") : ""}`);
  if (d === "c") expect(/Write the first one/.test(says), "c: an empty topic keeps its invitation when picked");
  // Lessons: next and previous to the end.
  await page.goto(`${base}/lesson.html?l=94`, { waitUntil: "networkidle" });
  const end = await page.evaluate(() => (document.querySelector("main") ?? document.body).innerText.replace(/\s+/g, " "));
  expect(/Previous/.test(end) && /catalog/i.test(end) && /course/i.test(end), `${d}: the last lesson offers Previous, the course and the catalog`);
  for (const name of ["catalog", "lesson"]) {
    for (const width of ["wide", "desk", "phone"] as const) {
      const c2 = await open(width, "light"); const p2 = await c2.newPage();
      await p2.goto(`${base}/${name}.html`, { waitUntil: "networkidle" });
      const shapes = await corners(p2);
      console.log(`    ${d} ${name} ${width}: ${shapes.length} corner shapes: ${shapes.join(" | ")}`);
      await c2.close();
    }
  }
  expect(errors.length === 0, `${d}: no page errors${errors.length ? `: ${errors.join(" | ")}` : ""}`);
  await context.close();
}
console.log(wrong.length ? `${wrong.length} not as expected:\n${wrong.join("\n")}` : "all as expected");
await close();
