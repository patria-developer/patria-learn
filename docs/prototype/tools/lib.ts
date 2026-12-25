/**
 * What the picture scripts in this folder share. They only read the running site, except walk.ts,
 * which makes one course under a new name and deletes it again.
 * Run them from the repo's root: `bun docs/prototype/tools/<script>.ts`.
 */
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

export const site = process.env.SITE ?? "http://127.0.0.1:4100";
export const here = resolve(import.meta.dir, "..");
export const shots = join(here, "shots");

export const widths = { wide: [2048, 1152], desk: [1280, 800], phone: [390, 844] } as const;
export type Width = keyof typeof widths;
export type Mode = "light" | "dark";

let browser: Browser | undefined;
export async function launch() {
  browser ??= await chromium.launch();
  return browser;
}
export async function close() {
  await browser?.close();
}

/** A window of one width in one mode. `state` is a signed-in person's cookies, from signIn. */
export async function open(width: Width, mode: Mode, state?: Awaited<ReturnType<BrowserContext["storageState"]>>, motion = false) {
  const [w, h] = widths[width];
  const context = await (await launch()).newContext({
    viewport: { width: w, height: h },
    reducedMotion: motion ? "no-preference" : "reduce",
    storageState: state,
    baseURL: site,
    isMobile: width === "phone",
    hasTouch: width === "phone",
  });
  await context.addInitScript((mode) => localStorage.setItem("mode", mode), mode);
  return context;
}

/** Signs in on the practice page, as one of its people or as any new name, and gives back the cookies. */
export async function signIn(name: string) {
  const context = await (await launch()).newContext({ baseURL: site });
  const page = await context.newPage();
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const known = page.getByRole("button", { name, exact: true });
  if (await known.count()) await known.click();
  else {
    await page.getByLabel("Another name").fill(name);
    await page.getByRole("button", { name: "Sign in with this name" }).click();
  }
  await page.waitForURL((url) => url.origin === site);
  await page.waitForLoadState("networkidle");
  const state = await context.storageState();
  await context.close();
  return state;
}

export async function shoot(page: Page, file: string, fullPage = true) {
  const path = join(shots, file);
  mkdirSync(dirname(path), { recursive: true });
  await page.screenshot({ path, fullPage, type: "jpeg", quality: 82 });
  return path;
}

/** Where the prototype pages are served: `bun docs/prototype/tools/serve.ts` (or `bun run docs` with DOCS=http://127.0.0.1:4180). */
export const docs = process.env.DOCS ?? "http://127.0.0.1:4181";

/** What a prototype page must be: no wider than the window, readable contrast, nothing cut, no errors. Runs in the page. */
export const soundness = (page: Page) =>
  page.evaluate(() => {
    const parse = (color: string) => {
      const m = color.match(/rgba?\(([^)]+)\)/);
      if (!m) return undefined;
      const [r, g, b, a = "1"] = m[1]!.split(/[ ,/]+/).filter(Boolean);
      return { r: +r!, g: +g!, b: +b!, a: +a };
    };
    const over = (top: any, under: any) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a) });
    const lum = ({ r, g, b }: any) => { const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const behind = (el: Element) => {
      const stack: any[] = [];
      for (let box: Element | null = el; box; box = box.parentElement) {
        const style = getComputedStyle(box);
        if (style.backgroundImage !== "none") return undefined;
        const c = parse(style.backgroundColor);
        if (c && c.a > 0) { stack.push(c); if (c.a === 1) break; }
      }
      let base = { r: 255, g: 255, b: 255 };
      for (const c of stack.reverse()) base = over(c, base);
      return base;
    };
    const low: string[] = [];
    const cut: string[] = [];
    const sizes = new Set<string>();
    const pen = document.createElement("canvas").getContext("2d")!;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement!;
      const text = node.nodeValue!.trim();
      if (!text || !el.checkVisibility() || el.closest("script, style")) continue;
      const style = getComputedStyle(el);
      const px = parseFloat(style.fontSize);
      sizes.add(`${+(px / 16).toFixed(3)}rem`);
      const color = parse(style.color);
      const on = behind(el);
      if (color && on) {
        const fg = over(color, on);
        const [a, b] = [lum(fg), lum(on)];
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        const large = px >= 24 || (px >= 18.66 && +style.fontWeight >= 700);
        if (ratio < (large ? 3 : 4.5)) low.push(`${ratio.toFixed(2)} "${text.slice(0, 30)}"`);
      }
      // Letters cut by a box that hides what doesn't fit.
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const letters = pen.measureText("Égjpqy");
      const range = document.createRange();
      range.selectNodeContents(node);
      let lines = [...range.getClientRects()].filter((line) => line.width);
      for (let box: Element | null = el; box && box !== document.body; box = box.parentElement) {
        const { overflowY, display, position } = getComputedStyle(box);
        if (display === "inline" || overflowY === "visible") continue;
        const { top, bottom, width } = box.getBoundingClientRect();
        if (overflowY === "auto" || overflowY === "scroll") { lines = lines.filter((line) => line.top >= top && line.bottom <= bottom); continue; }
        if (width <= 1 && position === "absolute") break;
        for (const line of lines) {
          const baseline = line.top + letters.fontBoundingBoxAscent;
          if (baseline <= top || baseline >= bottom) continue;
          const worst = Math.max(top - (baseline - letters.actualBoundingBoxAscent), baseline + letters.actualBoundingBoxDescent - bottom);
          if (worst > 0.5) cut.push(`${worst.toFixed(1)}px "${text.slice(0, 30)}"`);
        }
      }
    }
    const small = [...document.querySelectorAll("a, button, input, select, textarea, [role=button]")].filter((el) => el.checkVisibility() && !el.closest("p, li p, aside")).map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ r }) => r.width > 1 && (r.width < 24 || r.height < 24)).map(({ el, r }) => `${Math.round(r.width)}x${Math.round(r.height)} "${(el.textContent ?? "").trim().slice(0, 20)}"`);
    return { tooWide: document.documentElement.scrollWidth - document.documentElement.clientWidth, low: [...new Set(low)], cut: [...new Set(cut)], small: [...new Set(small)], sizes: [...sizes].sort() };
  });
