/**
 * Direction C's own look at the states the shared check doesn't open, and two measurements:
 * letters in the longest line of lesson text, and how far down a phone's first course starts.
 * `bun docs/prototype/directions/c/look.ts` writes shots/directions/c-extra-*.jpg. Needs `bun run docs`.
 */
import { close, docs, open, shoot, soundness, type Mode, type Width } from "../../tools/lib";

const base = `${docs}/prototype/directions/c`;
const states: [string, string, Width, Mode][] = [
  ["long", "lesson.html?long=1", "wide", "light"],
  ["long-desk", "lesson.html?long=1", "desk", "dark"],
  ["long-phone", "lesson.html?long=1", "phone", "light"],
  ["level", "catalog.html?level=beginner", "wide", "light"],
  ["level-desk", "catalog.html?level=intermediate", "desk", "dark"],
  ["level-phone", "catalog.html?level=advanced", "phone", "light"],
  ["none", "catalog.html?q=zzzz", "wide", "light"],
  ["none-phone", "catalog.html?q=zzzz", "phone", "dark"],
  ["search", "catalog.html?q=git", "wide", "light"],
  ["topic", "catalog.html?topic=Other", "wide", "light"],
  ["cell", "catalog.html?topic=Other&level=beginner&sort=title", "wide", "light"],
  ["cell-phone", "catalog.html?topic=Other&level=beginner", "phone", "light"],
  ["tablet", "catalog.html", "desk", "light"],
  ["no-code", "lesson.html?l=90", "wide", "light"],
  ["no-code-desk", "lesson.html?l=90", "desk", "light"],
  ["last", "lesson.html?l=94", "desk", "light"],
];
let problems = 0;
for (const [name, path, width, mode] of states) {
  const context = await open(width, mode);
  await context.addInitScript((mode) => localStorage.setItem("proto-mode", mode), mode);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  if (name === "tablet") await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(`${base}/${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  await shoot(page, `directions/c-extra-${name}.jpg`);
  const got = await soundness(page);
  const bad = [got.tooWide > 0 && `${got.tooWide}px too wide`, got.low.length && `low contrast: ${got.low.slice(0, 6).join(", ")}`, got.cut.length && `cut letters: ${got.cut.slice(0, 4).join(", ")}`, got.small.length && `small targets: ${got.small.slice(0, 6).join(", ")}`, errors.length && `errors: ${errors.join(" | ")}`].filter(Boolean);
  problems += bad.length;
  console.log(`${name} (${path}, ${width} ${mode}): ${bad.length ? bad.join("; ") : "sound"} (${got.sizes.length} text sizes)`);
  if (name === "long") {
    await page.getByRole("button", { name: "All lessons" }).click();
    await page.waitForTimeout(400);
    await shoot(page, "directions/c-extra-long-panel.jpg", false);
    console.log(`  panel: ${await page.locator(".panel a").count()} lessons listed, current in view: ${await page.locator('.panel a[aria-current="page"]').isVisible()}`);
  }
  await context.close();
}

// Letters in each line of lesson text: a line is the run of letters that share one top.
for (const width of ["wide", "desk", "phone"] as Width[]) {
  const context = await open(width, "light");
  const page = await context.newPage();
  await page.goto(`${base}/lesson.html`, { waitUntil: "networkidle" });
  const lines = await page.evaluate(() => {
    const all: string[] = [];
    for (const block of document.querySelectorAll(".prose > p")) {
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      const rows = new Map<number, string>();
      const range = document.createRange();
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (let at = 0; at < node.textContent!.length; at++) {
          range.setStart(node, at);
          range.setEnd(node, at + 1);
          const box = range.getClientRects()[0];
          if (!box) continue;
          const row = [...rows.keys()].find((top) => Math.abs(top - box.bottom) < 12) ?? Math.round(box.bottom);
          rows.set(row, (rows.get(row) ?? "") + node.textContent![at]);
        }
      }
      all.push(...[...rows.values()].map((line) => line.trim()));
    }
    return all;
  });
  const longest = lines.reduce((a, b) => (b.length > a.length ? b : a), "");
  const full = lines.filter((line) => line.length > longest.length * 0.8);
  console.log(`lesson ${width}: longest line ${longest.length} letters with spaces ("${longest}"), full lines average ${Math.round(full.reduce((sum, line) => sum + line.length, 0) / full.length)}`);
  await context.close();
}

// A phone: where the first course starts.
{
  const context = await open("phone", "light");
  const page = await context.newPage();
  await page.goto(`${base}/catalog.html`, { waitUntil: "networkidle" });
  console.log(`catalog phone: first course starts ${Math.round((await page.locator(".course").first().boundingBox())!.y)} px down`);
  // Typing narrows the board, and Back leaves it.
  await page.getByRole("searchbox").fill("git");
  await page.waitForTimeout(100);
  console.log(`  after typing "git": ${await page.locator(".course:visible").count()} courses shown, address ${new URL(page.url()).search}`);
  await context.close();
}
// Pressing: a level head, Back, a mark of the track, the mode switch, and the keyboard.
{
  const context = await open("desk", "light");
  const page = await context.newPage();
  await page.goto(`${base}/catalog.html`, { waitUntil: "networkidle" });
  const shown = () => page.locator(".course:visible").count();
  const all = await shown();
  await page.locator(".head", { hasText: "Intermediate" }).click();
  const picked = [new URL(page.url()).search, await shown()];
  await page.locator(".topic a", { hasText: "Backend" }).click();
  const cell = [new URL(page.url()).search, await shown()];
  await page.goBack();
  await page.goBack();
  console.log(`catalog desk: ${all} courses shown; Intermediate pressed: ${picked.join(" ")}; then Backend: ${cell.join(" ")}; Back twice: "${new URL(page.url()).search}" ${await shown()}`);


  await page.locator(".mode").focus();
  await page.keyboard.press("Enter");
  console.log(`  mode after Enter on the switch: ${await page.evaluate(() => document.documentElement.dataset.mode)}, kept: ${await page.evaluate(() => localStorage.getItem("proto-mode"))}`);
  await page.goto(`${base}/lesson.html`, { waitUntil: "networkidle" });
  await page.locator(".marks a").nth(3).hover();
  const said = await page.locator("#where").textContent();
  await page.mouse.move(5, 700);
  console.log(`lesson: over the fourth mark the line says "${said}", away from it "${await page.locator("#where").textContent()}"`);
  await page.locator(".next").click();
  await page.waitForLoadState("networkidle");
  console.log(`  next goes to ${new URL(page.url()).search}: "${await page.locator("h1").textContent()}"`);
  await context.close();
}
console.log(problems ? `${problems} problems` : "all sound");
await close();
