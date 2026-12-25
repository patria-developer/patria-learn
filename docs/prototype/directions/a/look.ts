/**
 * Looks at the states of direction A that the shared pictures don't cover, and measures what the brief asks for.
 * Run: bun docs/prototype/directions/a/look.ts
 */
import { close, docs, open as openContext, shoot, soundness, type Mode, type Width } from "../../tools/lib";

/** A page of its own window, in the mode asked for. */
async function open(width: Width, mode: Mode, _state?: undefined, motion = false) {
  const context = await openContext(width, mode, undefined, motion);
  await context.addInitScript((m) => localStorage.setItem("proto-mode", m), mode);
  return context.newPage();
}

const base = `${docs}/prototype/directions/a`;
const states: [string, string, "wide" | "desk" | "phone", "light" | "dark"][] = [
  ["a-x-long-wide", "lesson.html?long=1", "wide", "light"],
  ["a-x-long-phone", "lesson.html?long=1", "phone", "dark"],
  ["a-x-last-desk", "lesson.html?l=94", "desk", "light"],
  ["a-x-last-wide", "lesson.html?l=94", "wide", "dark"],
  ["a-x-nothing-wide", "catalog.html?q=zzzz", "wide", "light"],
  ["a-x-nothing-phone", "catalog.html?q=zzzz", "phone", "light"],
  ["a-x-other-desk", "catalog.html?topic=Other&sort=title", "desk", "light"],
  ["a-x-other-phone", "catalog.html?topic=Other&level=advanced", "phone", "dark"],
];
for (const [file, address, width, mode] of states) {
  const page = await open(width, mode);
  await page.goto(`${base}/${address}`);
  await page.waitForLoadState("networkidle");
  const problems = await soundness(page);
  console.log(file, JSON.stringify({ ...problems, sizes: problems.sizes.length }));
  await shoot(page, `directions/${file}.jpg`, false);
  await page.context().close();
}

// Letters in each full line of the first paragraphs of the lesson, at the three widths.
for (const width of ["wide", "desk", "phone"] as const) {
  const page = await open(width, "light");
  const all: number[] = [];
  for (const l of [90, 91, 92, 93, 94]) {
  await page.goto(`${base}/lesson.html?l=${l}`);
  await page.waitForLoadState("networkidle");
  const got = await page.evaluate(() => {
    const counts: number[] = [];
    for (const p of document.querySelectorAll("#body > p")) {
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      // Code inside a sentence sits a little higher or lower than the words: letters within 10 px are one line.
      const tops: [number, number][] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const range = document.createRange();
        for (let at = 0; at < node.textContent!.length; at++) {
          range.setStart(node, at);
          range.setEnd(node, at + 1);
          const box = range.getBoundingClientRect();
          const middle = box.top + box.height / 2;
          const line = tops.find((each) => Math.abs(each[0] - middle) < 10);
          if (line) line[1]++;
          else tops.push([middle, 1]);
        }
      }
      const perLine = tops.map((each) => each[1]);
      counts.push(...perLine.slice(0, -1)); // the last line of a paragraph is not a full one
    }
    return counts;
  });
  all.push(...got);
  }
  const lines = all;
  const sorted = [...lines].sort((a, b) => a - b);
  console.log(`letters a line, ${width}: ${lines.length} full lines, middle ${sorted[Math.floor(sorted.length / 2)]}, mean ${(lines.reduce((a, b) => a + b, 0) / lines.length).toFixed(1)}, all ${sorted.join(" ")}`);
  await page.context().close();
}

// Phone: where the first course starts, and whether the long list opens at the current lesson.
{
  const page = await open("phone", "light");
  await page.goto(`${base}/catalog.html`);
  console.log("phone, first course starts at", await page.evaluate(() => Math.round(document.querySelector(".card")!.getBoundingClientRect().top)), "px");
  await page.context().close();
}
{
  const page = await open("wide", "light");
  await page.goto(`${base}/lesson.html?long=1`);
  console.log("long list:", await page.evaluate(() => {
    const box = document.querySelector<HTMLElement>(".lesson-layout > .lesson-list")!;
    const link = box.querySelector('[aria-current="page"]')!.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    return { boxHeight: Math.round(frame.height), scrolls: box.scrollHeight > box.clientHeight, currentInView: link.top >= frame.top && link.bottom <= frame.bottom, pageHeight: document.documentElement.scrollHeight };
  }));
  await page.context().close();
}

// With movement allowed: a filter press changes the address, Back brings the list back, the search narrows.
{
  const page = await open("desk", "light", undefined, true);
  await page.goto(`${base}/catalog.html`);
  await page.locator(".filters a", { hasText: "Backend" }).click();
  await page.waitForTimeout(400);
  const afterTopic = [page.url().split("/").pop(), await page.locator(".card").count()];
  await page.locator("#order a", { hasText: "Shortest" }).click();
  await page.waitForTimeout(400);
  const afterOrder = [page.url().split("/").pop(), await page.locator(".card h2").first().innerText()];
  await page.goBack();
  await page.goBack();
  await page.waitForTimeout(400);
  const afterBack = [page.url().split("/").pop(), await page.locator(".card").count()];
  await page.locator("#search input").fill("git");
  await page.waitForTimeout(600);
  const afterSearch = [page.url().split("/").pop(), await page.locator(".card").count()];
  console.log("filter walk:", JSON.stringify({ afterTopic, afterOrder, afterBack, afterSearch }));
  await page.context().close();
}
await close();
