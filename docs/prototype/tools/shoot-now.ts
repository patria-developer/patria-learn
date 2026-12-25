/**
 * Pictures of today's site, every page at 2048, 1280 and 390 px, in light and dark, and what each page really uses:
 * text sizes, weights, corners, shadows, gaps, movement and contrast. Changes nothing on the site, except that
 * "Audit Visitor" becomes a member with no courses.
 * `bun docs/prototype/tools/shoot-now.ts [only-this-name]` writes to docs/prototype/shots/now/ and shots/metrics.json.
 */
import type { Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { close, open, shoot, shots, signIn, site, widths, type Mode, type Width } from "./lib";

type Shot = { name: string; path: string; who?: string; then?: (page: Page) => Promise<void> };
const only = process.argv[2];

const hrefs = async (path: string, pattern: RegExp) => {
  const html = await (await fetch(site + path)).text();
  return [...new Set([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!).filter((href) => pattern.test(href)))];
};
const firstLesson = async (course: string) => (await hrefs(course, /^\/courses\/\d+[^/]*\/\d+/))[0]!;

const list: Shot[] = [
  { name: "catalog", path: "/" },
  { name: "catalog-topic", path: "/?topic=5&level=beginner" },
  { name: "catalog-search", path: "/?q=git" },
  { name: "catalog-nothing", path: "/?q=zzzzqq" },
  { name: "catalog-page-2", path: "/?page=2" },
  { name: "course", path: "/courses/39-intro-to-git" },
  { name: "course-long", path: "/courses/21" },
  { name: "course-japanese", path: "/courses/23" },
  { name: "course-no-description", path: "/courses/22" },
  { name: "course-no-lessons", path: "/courses/26" },
  { name: "lesson", path: "/courses/39-intro-to-git/91-your-first-commit" },
  { name: "lesson-last", path: "/courses/39-intro-to-git/94-pull-requests" },
  { name: "lesson-of-100", path: await firstLesson("/courses/21") },
  { name: "lesson-blocks", path: await firstLesson("/courses/29") },
  { name: "sign-in", path: "/sign-in" },
  { name: "sign-in-cancelled", path: "/sign-in?error=access_denied" },
  { name: "privacy", path: "/privacy" },
  { name: "not-found", path: "/courses/99999" },
  { name: "not-found-page", path: "/nothing-here" },
  { name: "kit", path: "/kit" },
  { name: "my-courses", path: "/my-courses", who: "Rina" },
  { name: "my-courses-drafts", path: "/my-courses?show=draft", who: "Rina" },
  { name: "my-courses-empty", path: "/my-courses", who: "Audit Visitor" },
  { name: "new-course", path: "/my-courses/new", who: "Rina" },
  {
    name: "account-menu",
    path: "/",
    who: "Rina",
    then: async (page) => {
      await page.locator('[aria-label^="Account menu for "]').click();
      await page.waitForTimeout(300);
    },
  },
  { name: "admin", path: "/admin", who: "Admin Sari" },
  { name: "admin-search", path: "/admin?q=git", who: "Admin Sari" },
  { name: "admin-refused", path: "/admin", who: "Dimas" },
];

/** Everything a page really uses, counted. Runs inside the page. */
const measure = () => {
  const count = (map: Record<string, { n: number; eg: string }>, key: string, eg: string) => {
    (map[key] ??= { n: 0, eg }).n++;
  };
  const out = {
    size: {} as Record<string, { n: number; eg: string }>,
    weight: {} as Record<string, { n: number; eg: string }>,
    lineHeight: {} as Record<string, { n: number; eg: string }>,
    radius: {} as Record<string, { n: number; eg: string }>,
    shadow: {} as Record<string, { n: number; eg: string }>,
    gap: {} as Record<string, { n: number; eg: string }>,
    padding: {} as Record<string, { n: number; eg: string }>,
    motion: {} as Record<string, { n: number; eg: string }>,
    textColor: {} as Record<string, { n: number; eg: string }>,
    fill: {} as Record<string, { n: number; eg: string }>,
    lowContrast: [] as { text: string; ratio: number; color: string; on: string; size: string; weight: string }[],
    measureCh: [] as { eg: string; ch: number }[],
    small: [] as { eg: string; w: number; h: number }[],
  };
  const parse = (color: string) => {
    const m = color.match(/rgba?\(([^)]+)\)/);
    if (!m) return undefined;
    const [r, g, b, a = "1"] = m[1]!.split(/[ ,/]+/).filter(Boolean);
    return { r: +r!, g: +g!, b: +b!, a: +a };
  };
  const over = (top: { r: number; g: number; b: number; a: number }, under: { r: number; g: number; b: number }) => ({
    r: top.r * top.a + under.r * (1 - top.a),
    g: top.g * top.a + under.g * (1 - top.a),
    b: top.b * top.a + under.b * (1 - top.a),
  });
  const lum = ({ r, g, b }: { r: number; g: number; b: number }) => {
    const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  /** The fill behind an element: the nearest ones that aren't see-through, put on top of each other. A picture behind it isn't known. */
  const behind = (el: Element) => {
    const stack: { r: number; g: number; b: number; a: number }[] = [];
    for (let box: Element | null = el; box; box = box.parentElement) {
      const style = getComputedStyle(box);
      if (style.backgroundImage !== "none") return undefined;
      const c = parse(style.backgroundColor);
      if (c && c.a > 0) {
        stack.push(c);
        if (c.a === 1) break;
      }
    }
    let base = { r: 255, g: 255, b: 255 };
    for (const c of stack.reverse()) base = over(c, base);
    return base;
  };
  const eg = (el: Element, text = "") => `${el.tagName.toLowerCase()} "${(text || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 36)}"`;
  const hex = ({ r, g, b }: { r: number; g: number; b: number }) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

  for (const el of document.body.querySelectorAll("*")) {
    if (!(el as HTMLElement).checkVisibility?.()) continue;
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (style.borderTopLeftRadius !== "0px" || style.borderBottomLeftRadius !== "0px") {
      const r = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius];
      count(out.radius, r.every((v) => v === r[0]) ? r[0]! : r.join(" "), eg(el));
    }
    if (style.boxShadow !== "none") count(out.shadow, style.boxShadow, eg(el));
    if (["flex", "grid", "inline-flex"].includes(style.display) && style.rowGap !== "normal" && style.rowGap !== "0px") count(out.gap, style.rowGap, eg(el));
    for (const side of [style.paddingTop, style.paddingLeft]) if (side !== "0px") count(out.padding, side, eg(el));
    if (style.transitionDuration.split(",").some((d) => parseFloat(d) > 0)) count(out.motion, `${style.transitionProperty} ${style.transitionDuration} ${style.transitionTimingFunction}`.slice(0, 120), eg(el));
    if (style.animationName !== "none") count(out.motion, `animation ${style.animationName} ${style.animationDuration}`, eg(el));
    const fill = parse(style.backgroundColor);
    if (fill && fill.a > 0 && box.width > 24) count(out.fill, fill.a === 1 ? hex(fill) : style.backgroundColor, eg(el));
    if (el.matches("a, button, input, select, textarea, [role=button]") && (box.width < 24 || box.height < 24)) out.small.push({ eg: eg(el), w: Math.round(box.width), h: Math.round(box.height) });
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set<Element>();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement!;
    const text = node.nodeValue!.trim();
    if (!text || !el.checkVisibility() || el.closest("script, style, noscript")) continue;
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (box.width <= 1 || box.height <= 1) continue;
    const px = parseFloat(style.fontSize);
    count(out.size, `${+(px / 16).toFixed(4)}rem`, eg(el, text));
    count(out.weight, style.fontWeight, eg(el, text));
    count(out.lineHeight, style.lineHeight === "normal" ? "normal" : (parseFloat(style.lineHeight) / px).toFixed(2), eg(el, text));
    const color = parse(style.color);
    const on = behind(el);
    if (color) count(out.textColor, hex(over(color, on ?? { r: 255, g: 255, b: 255 })), eg(el, text));
    if (color && on) {
      const fg = over(color, on);
      const [a, b] = [lum(fg), lum(on)];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const large = px >= 24 || (px >= 18.66 && +style.fontWeight >= 700);
      if (ratio < (large ? 3 : 4.5)) out.lowContrast.push({ text: text.slice(0, 40), ratio: +ratio.toFixed(2), color: hex(fg), on: hex(on), size: style.fontSize, weight: style.fontWeight });
    }
    if (el.tagName === "P" && !seen.has(el) && text.length > 120) {
      seen.add(el);
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      if (lines > 1) out.measureCh.push({ eg: eg(el, text), ch: Math.round(el.textContent!.length / lines) });
    }
  }
  return { ...out, height: document.documentElement.scrollHeight, title: document.title, h1: document.querySelector("h1")?.textContent ?? "" };
};

const states = new Map<string, Awaited<ReturnType<typeof signIn>>>();
const metrics: Record<string, unknown> = {};
const picked = list.filter((each) => !only || each.name === only);

for (const who of new Set(picked.map((each) => each.who).filter(Boolean))) states.set(who!, await signIn(who!));

// Rina's own pages, by what her list links to.
if (!only || only.startsWith("write")) {
  const context = await open("desk", "light", states.get("Rina") ?? (await signIn("Rina")));
  states.set("Rina", await context.storageState());
  const page = await context.newPage();
  await page.goto("/my-courses");
  const rows = await page.locator('a[href^="/my-courses/"]').evaluateAll((links) => links.map((a) => ({ href: a.getAttribute("href")!, text: a.textContent!.trim() })));
  console.log("Rina's list:", JSON.stringify(rows));
  const courses = rows.filter((row) => /^\/my-courses\/\d+$/.test(row.href));
  for (const [index, course] of courses.slice(0, 4).entries()) {
    picked.push({ name: `write-course-${index + 1}`, path: course.href, who: "Rina" });
    await page.goto(course.href);
    const lesson = await page.locator(`a[href^="${course.href}/"]`).first().getAttribute("href").catch(() => null);
    if (lesson && index < 2) picked.push({ name: `write-lesson-${index + 1}`, path: lesson, who: "Rina" });
  }
  await context.close();
}

for (const width of Object.keys(widths) as Width[]) {
  for (const mode of ["light", "dark"] as Mode[]) {
    for (const each of picked) {
      const context = await open(width, mode, each.who ? states.get(each.who) : undefined);
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const response = await page.goto(each.path, { waitUntil: "networkidle" });
      await each.then?.(page);
      await shoot(page, `now/${each.name}-${width}-${mode}.jpg`);
      const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      metrics[`${each.name}|${width}|${mode}`] = { path: each.path, who: each.who ?? "nobody", status: response?.status(), ends: new URL(page.url()).pathname + new URL(page.url()).search, tooWide, errors, ...(await page.evaluate(measure)) };
      console.log(`${each.name} ${width} ${mode}: ${response?.status()} ${tooWide ? `${tooWide}px too wide` : "fits"} ${errors.length ? errors.join(" | ") : ""}`);
      await context.close();
    }
  }
}
writeFileSync(join(shots, only ? `metrics-${only}.json` : "metrics.json"), JSON.stringify(metrics, null, 1));
await close();
