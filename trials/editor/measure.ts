/**
 * Measures both editor trials with the same steps. Build first (`bun run build`), keep the docs server
 * running, then: `bun measure.ts` (all), or `bun measure.ts bytes insert phone json hostile paste a11y undo typing lines official`.
 * Raw results also go to results.json.
 */
import { chromium, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const BASE = process.env.TRIAL_URL ?? "http://127.0.0.1:4180/trials/editor";
const EDITORS = ["tiptap", "blocknote"] as const;
type Name = (typeof EDITORS)[number];
const wanted = process.argv.slice(2);
const want = (s: string) => wanted.length === 0 || wanted.includes(s);
const results: Record<string, unknown> = {};
const rows: [string, string, string][] = [];
const row = (what: string, tiptap: string, blocknote: string) => rows.push([what, tiptap, blocknote]);

const browser: Browser = await chromium.launch();

type Opened = { page: Page; errors: string[]; outside: string[]; close: () => Promise<void> };
/** A fresh browser with nothing stored; anything outside this computer is blocked and noted. */
async function open(path: string, stored?: { name: Name; doc: unknown }, options: BrowserContextOptions = {}): Promise<Opened> {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 }, ...options });
  const outside: string[] = [];
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => (outside.push(route.request().url()), route.abort()));
  if (stored)
    await context.addInitScript(([k, v]) => {
      if (!sessionStorage.getItem("seeded")) (localStorage.setItem(k!, v!), sessionStorage.setItem("seeded", "1"));
    }, [`trial:${stored.name}`, JSON.stringify(stored.doc)] as const);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message.split("\n")[0]!.slice(0, 200)));
  await page.goto(`${BASE}/${path}`, { waitUntil: "load" });
  await page.waitForTimeout(250);
  return { page, errors, outside, close: () => context.close() };
}

const sleep = (page: Page, ms = 450) => page.waitForTimeout(ms);
const saved = async (page: Page, name: Name) => JSON.parse((await page.evaluate((k) => localStorage.getItem(k), `trial:${name}`)) ?? "null");
const blocksOf = (name: Name, doc: any): any[] => (name === "tiptap" ? (doc?.content ?? []) : (doc ?? []));
const textOf = (node: any): string =>
  node?.text ?? (Array.isArray(node) ? node.map(textOf).join("") : Array.isArray(node?.content) ? node.content.map(textOf).join("") : "");
const outline = (name: Name, doc: any) => blocksOf(name, doc).map((b) => (textOf(b) ? `${b.type}(${textOf(b)})` : b.type)).join(" ");

// ---------- documents ----------
const make = {
  tiptap: {
    doc: (blocks: any[]) => ({ type: "doc", content: blocks }),
    p: (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] }),
    heading: (text: string) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] }),
    callout: (text: string) => ({ type: "callout", content: [{ type: "text", text }] }),
    code: (text: string) => ({ type: "codeBlock", content: [{ type: "text", text }] }),
    li: (text: string) => ({ type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text }] }] }] }),
    link: (href: string) => ({ type: "paragraph", content: [{ type: "text", text: "click me", marks: [{ type: "link", attrs: { href } }] }] }),
    image: (src?: string) => ({ type: "image", attrs: src === undefined ? {} : { src } }),
    video: (videoId?: string) => ({ type: "youtube", attrs: videoId === undefined ? {} : { videoId } }),
    unknown: () => ({ type: "quiz", attrs: { answer: 2 }, content: [{ type: "text", text: "from a newer editor" }] }),
    bareHeading: () => ({ type: "heading", content: [{ type: "text", text: "no level" }] }),
  },
  blocknote: {
    doc: (blocks: any[]) => blocks,
    p: (text: string) => ({ type: "paragraph", content: [{ type: "text", text, styles: {} }] }),
    heading: (text: string) => ({ type: "heading", props: { level: 2 }, content: [{ type: "text", text, styles: {} }] }),
    callout: (text: string) => ({ type: "callout", content: [{ type: "text", text, styles: {} }] }),
    code: (text: string) => ({ type: "codeBlock", content: [{ type: "text", text, styles: {} }] }),
    li: (text: string) => ({ type: "bulletListItem", content: [{ type: "text", text, styles: {} }] }),
    link: (href: string) => ({ type: "paragraph", content: [{ type: "link", href, content: [{ type: "text", text: "click me", styles: {} }] }] }),
    image: (url?: string) => ({ type: "image", props: url === undefined ? {} : { url } }),
    video: (videoId?: string) => ({ type: "youtube", props: videoId === undefined ? {} : { videoId } }),
    unknown: () => ({ type: "quiz", props: { answer: 2 }, content: [{ type: "text", text: "from a newer editor", styles: {} }] }),
    bareHeading: () => ({ type: "heading", content: [{ type: "text", text: "no level", styles: {} }] }),
  },
};

// ---------- 1. bytes ----------
async function sent(path: string, name: Name, menu: boolean) {
  const context = await browser.newContext();
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const page = await context.newPage();
  const files = new Map<string, Promise<Buffer>>();
  page.on("response", (r) => {
    if (/\.(js|css)$/.test(new URL(r.url()).pathname)) files.set(r.url(), r.body());
  });
  const d = make[name];
  await page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [`trial:${name}`, JSON.stringify(d.doc([d.p("hello")]))] as const);
  await page.goto(`${BASE}/${path}`, { waitUntil: "networkidle" });
  if (menu) {
    await page.locator(".ed").click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/");
    await page.getByRole("option").first().waitFor();
    await page.waitForLoadState("networkidle");
  }
  const sum = { js: 0, css: 0, rawJs: 0 };
  for (const [url, body] of files) {
    const bytes = await body;
    const kind = url.endsWith(".js") ? "js" : "css";
    sum[kind] += gzipSync(bytes).length;
    if (kind === "js") sum.rawJs += bytes.length;
  }
  await context.close();
  return sum;
}
const kb = (n: number) => `${(n / 1024).toFixed(1)} kB`;

if (want("bytes")) {
  const base = await sent("baseline.html", "tiptap", false);
  const out: any = { baseline: base };
  for (const name of EDITORS) out[name] = { editor: await sent(`${name}.html`, name, true), reader: await sent(`${name}-reader.html`, name, false) };
  out.staticJson = await sent("tiptap-static-json.html", "tiptap", false);
  out.staticPm = await sent("tiptap-static-pm.html", "tiptap", false);
  results.bytes = out;
  row("Editor page JS (gzip)", kb(out.tiptap.editor.js), kb(out.blocknote.editor.js));
  row("Editor page CSS (gzip)", kb(out.tiptap.editor.css), kb(out.blocknote.editor.css));
  row("Reader page JS, own renderer (gzip)", kb(out.tiptap.reader.js), kb(out.blocknote.reader.js));
  row("  of which over a React-only page", kb(out.tiptap.reader.js - base.js), kb(out.blocknote.reader.js - base.js));
  row("Reader page CSS (gzip)", kb(out.tiptap.reader.css), kb(out.blocknote.reader.css));
  row("Tiptap static renderer, JSON-only: over React", kb(out.staticJson.js - base.js), "n/a");
  row("Tiptap static renderer, with extensions: over React", kb(out.staticPm.js - base.js), "n/a");
  row("(React-only page, for scale)", kb(base.js), kb(base.js));
}

// ---------- 2. our lines ----------
if (want("lines")) {
  const lines = (...files: string[]) =>
    files.reduce((n, f) => {
      const text = readFileSync(new URL(f, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      return n + text.split("\n").filter((l) => l.trim() && !l.trim().startsWith("//")).length;
    }, 0);
  row("Lines: / menu (code + CSS)", `${lines("src/tiptap/slash.tsx", "src/tiptap/slash.css")}`, `${lines("src/blocknote/slash.tsx")} (+CSS in theme)`);
  row("Lines: callout (editor node)", `${lines("src/tiptap/callout.ts")}`, `${lines("src/blocknote/callout.tsx")}`);
  row("Lines: YouTube (editor node; link reader shared)", `${lines("src/tiptap/youtube.ts")}`, `${lines("src/blocknote/youtube.tsx")}`);
  row("Lines: theming", `${lines("src/tiptap/theme.css")}`, `${lines("src/blocknote/theme.css", "src/blocknote/theme.ts")}`);
  row("Lines: reader renderer", `${lines("src/tiptap/render.tsx", "src/tiptap/reader.css")}`, `${lines("src/blocknote/render.tsx", "src/blocknote/reader.css")}`);
  row("Lines: editor wiring (main + schema)", `${lines("src/tiptap/main.tsx", "src/tiptap/extensions.ts")}`, `${lines("src/blocknote/main.tsx", "src/blocknote/schema.ts")}`);
}

// ---------- 3/4. the five blocks ----------
const VIDEO = "dQw4w9WgXcQ";
const IMAGE = `${BASE}/sample.svg`;
const FIVE = [
  { q: "head", type: "heading" },
  { q: "code", type: "codeBlock" },
  { q: "ima", type: "image", address: IMAGE },
  { q: "vid", type: "youtube", address: `https://youtu.be/${VIDEO}` },
  { q: "call", type: "callout" },
];
const phone: BrowserContextOptions = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 };

async function insert(name: Name, item: (typeof FIVE)[number], touch: boolean) {
  const o = await open(`${name}.html`, undefined, touch ? phone : {});
  const { page } = o;
  try {
    const editor = page.locator(".ed");
    touch ? await editor.tap() : await editor.click();
    await page.keyboard.type(`/${item.q}`);
    await page.getByRole("option").first().waitFor({ timeout: 4000 });
    await sleep(page, 150);
    const count = await page.getByRole("option").count();
    let fits = true;
    if (touch) {
      const box = (await page.getByRole("listbox").boundingBox())!;
      fits = box.x >= 0 && box.x + box.width <= 390 && box.y >= 0 && box.y + box.height <= 664;
      await page.getByRole("option").first().tap();
    } else await page.keyboard.press("Enter");
    if (item.address) {
      const dialog = page.getByRole("dialog");
      await dialog.locator("input").fill(item.address);
      touch ? await dialog.getByRole("button", { name: "Add" }).tap() : await page.keyboard.press("Enter");
      await sleep(page, 150);
    }
    await page.keyboard.type("typed");
    await sleep(page);
    const doc = await saved(page, name);
    const blocks = blocksOf(name, doc);
    const at = blocks.findIndex((b) => b.type === item.type);
    const block = blocks[at];
    const ok =
      at >= 0 &&
      (item.type === "image" ? (block.attrs?.src ?? block.props?.url) === IMAGE && textOf(blocks[at + 1]) === "typed"
      : item.type === "youtube" ? (block.attrs?.videoId ?? block.props?.videoId) === VIDEO && textOf(blocks[at + 1]) === "typed"
      : textOf(block) === "typed");
    return { ok, filtered: count === 1, fits, got: outline(name, doc), errors: o.errors };
  } catch (e) {
    return { ok: false, filtered: false, fits: false, got: String(e).split("\n")[0], errors: o.errors };
  } finally {
    await o.close();
  }
}

async function menuKeys(name: Name) {
  const o = await open(`${name}.html`);
  const { page } = o;
  const k = page.keyboard;
  const options = page.getByRole("option");
  await page.locator(".ed").click();
  await k.type("/");
  await options.first().waitFor();
  const count = await options.count();
  const first = await page.locator("[role=option][aria-selected=true]").innerText();
  await k.press("ArrowDown");
  const down = await page.locator("[role=option][aria-selected=true]").innerText();
  await k.press("ArrowUp");
  await k.press("ArrowUp");
  const wrapped = await page.locator("[role=option][aria-selected=true]").innerText();
  await k.press("Escape");
  await sleep(page, 200);
  await options.first().waitFor({ state: "detached", timeout: 2000 }).catch(() => {});
  const closed = (await options.count()) === 0;
  await k.type("co");
  await sleep(page, 200);
  const stays = (await options.count()) === 0;
  await k.press("Enter");
  await k.type("/");
  await options.first().waitFor();
  await options.filter({ hasText: "Callout" }).click();
  await k.type("by mouse");
  await sleep(page);
  const mouse = blocksOf(name, await saved(page, name)).some((b) => b.type === "callout" && textOf(b) === "by mouse");
  // no match, and "/" inside code
  await k.press("Enter");
  await k.type("/zzzz");
  await sleep(page, 300);
  const noMatch = (await page.getByRole("listbox").count()) ? (await page.getByRole("listbox").innerText()).trim() : "menu closed";
  await o.close();
  const c = await open(`${name}.html`);
  await c.page.locator(".ed").click();
  await c.page.keyboard.type("/code");
  await c.page.getByRole("option").first().waitFor();
  await c.page.keyboard.press("Enter");
  await c.page.keyboard.type("a /");
  await sleep(c.page, 300);
  const inCode = await c.page.getByRole("option").count();
  await c.close();
  const has = (s: string, t: string) => s.includes(t);
  return {
    five: count === 5,
    arrows: has(first, "Heading") && has(down, "Code") && has(wrapped, "Callout"),
    escape: closed && stays,
    mouse,
    noMatch,
    offeredInsideCode: inCode > 0,
    errors: o.errors,
  };
}

if (want("insert")) {
  const out: any = {};
  for (const name of EDITORS) {
    out[name] = { keys: await menuKeys(name), five: [] as any[] };
    for (const item of FIVE) out[name].five.push({ type: item.type, ...(await insert(name, item, false)) });
  }
  results.insert = out;
  for (const item of FIVE) {
    const cell = (n: Name) => {
      const r = out[n].five.find((x: any) => x.type === item.type);
      return `${r.ok ? "pass" : `FAIL: ${r.got}`}${r.filtered ? "" : " (filter FAIL)"}`;
    };
    row(`Keyboard: ${item.type} via "/${item.q}"`, cell("tiptap"), cell("blocknote"));
  }
  const keys = (n: Name) => {
    const r = out[n].keys;
    return `five ${r.five ? "pass" : "FAIL"}, arrows+wrap ${r.arrows ? "pass" : "FAIL"}, Escape ${r.escape ? "pass" : "FAIL"}, mouse ${r.mouse ? "pass" : "FAIL"}; no match: "${r.noMatch}"; offered in code block: ${r.offeredInsideCode ? "YES" : "no"}`;
  };
  row("Menu behaviour", keys("tiptap"), keys("blocknote"));
}

if (want("phone")) {
  const out: any = {};
  for (const name of EDITORS) {
    out[name] = [];
    for (const item of FIVE) out[name].push({ type: item.type, ...(await insert(name, item, true)) });
    const o = await open(`${name}.html`, undefined, phone);
    await o.page.locator(".ed").tap();
    await o.page.keyboard.type("/");
    await o.page.getByRole("option").first().waitFor();
    out[`${name}Extra`] = {
      optionHeight: Math.min(...(await o.page.getByRole("option").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height))))),
      tooWide: await o.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    };
    await o.close();
  }
  results.phone = out;
  for (const item of FIVE) {
    const cell = (n: Name) => {
      const r = out[n].find((x: any) => x.type === item.type);
      return `${r.ok ? "pass" : `FAIL: ${r.got}`}${r.fits ? "" : " (menu off screen)"}`;
    };
    row(`Phone, touch: ${item.type}`, cell("tiptap"), cell("blocknote"));
  }
  const x = (n: Name) => `smallest option ${out[`${n}Extra`].optionHeight}px, page overflow ${out[`${n}Extra`].tooWide}px`;
  row("Phone sizes", x("tiptap"), x("blocknote"));
}

// ---------- 5. JSON ----------
if (want("json")) {
  const out: any = {};
  for (const name of EDITORS) {
    const d = make[name];
    const o = await open(`${name}.html`);
    const k = o.page.keyboard;
    await o.page.locator(".ed").click();
    await k.type("One paragraph.");
    await k.press("Enter");
    for (const [q, text, address] of [["call", "A callout.", ""], ["vid", "", `https://youtu.be/${VIDEO}`]] as const) {
      await k.type(`/${q}`);
      await o.page.getByRole("option").first().waitFor();
      await k.press("Enter");
      if (address) {
        await o.page.getByRole("dialog").locator("input").fill(address);
        await k.press("Enter");
        await sleep(o.page, 150);
      } else (await k.type(text), await k.press("Enter"));
    }
    await sleep(o.page);
    const first = await saved(o.page, name);
    await o.page.reload();
    await sleep(o.page);
    // Saving happens on a change, so make one and take it back.
    await o.page.locator(".ed p").first().click();
    await k.press("End");
    await k.type("x");
    await sleep(o.page);
    await k.press("Backspace");
    await sleep(o.page);
    const second = await saved(o.page, name);
    const same = JSON.stringify(first) === JSON.stringify(second);
    await o.close();
    // What the library fills in when the input is minimal (a document written by something else).
    const m = await open(`${name}.html`, { name, doc: d.doc([d.p("minimal")]) });
    await m.page.locator(".ed p").first().click();
    await m.page.keyboard.press("End");
    await m.page.keyboard.type("!");
    await sleep(m.page);
    const minimal = blocksOf(name, await saved(m.page, name))[0];
    await m.close();
    out[name] = { same, first, second, minimalBecomes: minimal, bytesFor3Blocks: JSON.stringify(blocksOf(name, first).slice(0, 3)).length };
  }
  results.json = out;
  row("save → load → save identical", out.tiptap.same ? "yes" : "NO", out.blocknote.same ? "yes" : "NO");
  row("Bytes for paragraph + callout + video", `${out.tiptap.bytesFor3Blocks}`, `${out.blocknote.bytesFor3Blocks}`);
}

// ---------- 6. hostile ----------
const FLAG = "javascript:window.top.__ran=1;void 0";
const CASES: [string, (d: (typeof make)[Name]) => any][] = [
  ["unknown block type", (d) => d.unknown()],
  ["heading without level", (d) => d.bareHeading()],
  ["image without address", (d) => d.image()],
  ["video without id", (d) => d.video()],
  ["javascript: link", (d) => d.link(FLAG)],
  ["javascript: image", (d) => d.image(FLAG)],
  ["data:text/html image", (d) => d.image("data:text/html,<script>parent.__ran=1</script>")],
  ["other site as video id", (d) => d.video("https://evil.example/embed/x")],
  ["video id breaking out", (d) => d.video('x" onload="window.__ran=1')],
  ["not a list of blocks", () => null],
];

async function look(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector(".ed") as HTMLElement | null;
    return {
      ran: Boolean((window as any).__ran),
      keep: Boolean(root?.innerText.includes("keep me")),
      notice: document.querySelector(".problem")?.textContent ?? "",
      bad: [...(root?.querySelectorAll("[href],[src]") ?? [])]
        .map((e) => e.getAttribute("href") ?? e.getAttribute("src") ?? "")
        .filter((v) => /^\s*(javascript|data:text)|evil\.example/i.test(v))
        .map((v) => v.slice(0, 60)),
    };
  });
}

async function hostile(path: string, name: Name, doc: unknown, edit: boolean) {
  const o = await open(path, { name, doc });
  await sleep(o.page, 400);
  const link = o.page.locator(".ed a").first();
  for (const modifiers of [[], ["Control"]] as ("Control")[][]) {
    if (await link.count()) await link.click({ modifiers, timeout: 2000 }).catch(() => {});
  }
  await sleep(o.page, 200);
  const seen = await look(o.page);
  let after: any;
  if (edit) {
    const p = o.page.locator(".ed p", { hasText: "keep me" }).first();
    // Type, as a person would: into the kept paragraph, or anywhere if it isn't there.
    const target = (await p.count()) ? p : o.page.locator(".ed").first();
    if (await target.count()) {
      await target.click({ timeout: 2000 }).catch(() => {});
      await o.page.keyboard.press("End");
      await o.page.keyboard.type("z");
      await sleep(o.page);
    }
    after = await saved(o.page, name);
  }
  const result = { ...seen, errors: o.errors, outside: o.outside.filter((u) => u.includes("evil")), after };
  await o.close();
  return result;
}

if (want("hostile")) {
  const out: any = {};
  const summary = (r: any, wholeDoc = false) =>
    [r.ran ? "RAN" : "", r.errors.length ? `error: ${r.errors[0].slice(0, 90)}` : "", r.keep || wholeDoc ? "" : "rest of lesson NOT shown", r.notice ? "notice shown" : "", r.bad.length ? `left in DOM: ${r.bad[0]}` : "", r.outside.length ? "requests evil.example" : ""]
      .filter(Boolean)
      .join("; ") || "safe, rest shown";
  for (const name of EDITORS) {
    const d = make[name];
    out[name] = {};
    for (const [label, build] of CASES) {
      const block = build(d);
      const doc = block === null ? { nonsense: true } : d.doc([d.p("keep me"), block]);
      const guarded = await hostile(`${name}.html`, name, doc, true);
      const raw = await hostile(`${name}.html?raw`, name, doc, true);
      const reader = await hostile(`${name}-reader.html`, name, doc, false);
      const lost = (r: any) => block !== null && !outline(name, r.after).includes("keep me");
      const survived = (r: any) => (block && label === "unknown block type" ? (JSON.stringify(r.after).includes("quiz") ? "" : "; unknown block DROPPED from saved copy") : "");
      out[name][label] = { guarded, raw, reader };
      out[name][label].text = {
        guarded: summary(guarded, block === null) + (lost(guarded) ? "; SAVED COPY LOST" : survived(guarded)),
        raw: summary(raw, block === null) + (lost(raw) ? "; SAVED COPY LOST" : survived(raw)),
        reader: summary(reader, block === null),
      };
    }
    if (name === "tiptap") {
      for (const variant of ["static-json", "static-pm"]) {
        for (const [label, build] of CASES) {
          const block = build(d);
          const doc = block === null ? { nonsense: true } : d.doc([d.p("keep me"), block]);
          const r = await hostile(`tiptap-${variant}.html`, name, doc, false);
          (out[variant] ??= {})[label] = summary(r, block === null);
        }
      }
    }
    // Typed into the dialogs.
    const o = await open(`${name}.html`);
    const refusals: string[] = [];
    for (const [q, value] of [["vid", "https://vimeo.com/123456"], ["vid", "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ"], ["ima", "javascript:alert(1)"], ["ima", "data:text/html,x"]] as const) {
      await o.page.locator(".ed").click();
      console.error("dialog", name, q, value);
      await o.page.keyboard.type(`/${q}`);
      await o.page.getByRole("option").first().waitFor();
      await o.page.keyboard.press("Enter");
      const dialog = o.page.getByRole("dialog");
      await dialog.locator("input").fill(value);
      await o.page.keyboard.press("Enter");
      refusals.push((await dialog.locator("[role=alert]").innerText()) ? "refused" : "ACCEPTED");
      await o.page.keyboard.press("Escape");
      await sleep(o.page, 200);
    }
    out[name].dialogs = refusals.join(",");
    await o.close();
  }
  results.hostile = out;
  for (const [label] of CASES) {
    row(`Hostile, editor as built: ${label}`, out.tiptap[label].text.guarded, out.blocknote[label].text.guarded);
    row(`Hostile, editor, library alone (?raw): ${label}`, out.tiptap[label].text.raw, out.blocknote[label].text.raw);
    row(`Hostile, our reader: ${label}`, out.tiptap[label].text.reader, out.blocknote[label].text.reader);
    row(`Hostile, Tiptap static renderer json / pm: ${label}`, `${out["static-json"][label]} / ${out["static-pm"][label]}`, "see server-util rows");
  }
  row("Bad addresses typed in the dialogs (2 video, 2 image)", out.tiptap.dialogs, out.blocknote.dialogs);
}

// ---------- 6b/7. paste ----------
const GDOCS = `<meta charset='utf-8'><b style="font-weight:normal;" id="docs-internal-guid-1a2b3c4d-7fff-aaaa-bbbb-123456789abc"><h2 dir="ltr" style="line-height:1.38;margin-top:18pt;margin-bottom:6pt;"><span style="font-size:16pt;font-family:Arial,sans-serif;color:#000000;background-color:transparent;font-weight:400;font-variant:normal;text-decoration:none;vertical-align:baseline;white-space:pre-wrap;">Lesson heading</span></h2><p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;"><span style="font-size:11pt;font-family:Arial,sans-serif;color:#ff0000;background-color:#ffff00;font-weight:400;white-space:pre-wrap;">Plain red </span><span style="font-size:11pt;font-family:Arial,sans-serif;color:#000000;font-weight:700;white-space:pre-wrap;">bold</span><span style="font-size:11pt;font-weight:400;white-space:pre-wrap;"> </span><span style="font-size:11pt;font-style:italic;white-space:pre-wrap;">italic</span><span style="font-size:11pt;white-space:pre-wrap;"> </span><a href="https://example.com/docs" style="text-decoration:none;"><span style="font-size:11pt;color:#1155cc;text-decoration:underline;white-space:pre-wrap;">a link</span></a></p><ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;"><li dir="ltr" style="list-style-type:disc;font-size:11pt;font-family:Arial,sans-serif;color:#000000;white-space:pre;" aria-level="1"><p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;" role="presentation"><span style="font-size:11pt;white-space:pre-wrap;">first item</span></p></li><li dir="ltr" style="list-style-type:disc;font-size:11pt;white-space:pre;" aria-level="1"><p dir="ltr" role="presentation"><span style="font-size:11pt;white-space:pre-wrap;">second item</span></p></li></ul><br></b>`;
const NOTION = `<meta charset='utf-8'><h2>Notion heading</h2><p style="color:rgb(55, 53, 47);font-family:ui-sans-serif;font-size:16px;">Notion <strong>bold</strong> <em>italic</em> <span style="color:rgba(68, 131, 97, 1);background:rgb(237, 243, 236)">green text</span> <a href="https://example.com/notion" style="color:inherit">a link</a></p><ul><li>first item</li><li>second item</li></ul><aside>💡 A Notion callout</aside><pre><code class="language-javascript">const a = 1;\nconsole.log(a);</code></pre><p></p><!-- notionvc: 0f0f0f0f-1111-2222-3333-444444444444 -->`;
const NOTION_MD = "## Notion heading\n\nNotion **bold** *italic* green text [a link](https://example.com/notion)\n\n- first item\n- second item\n\n<aside>\n💡 A Notion callout\n\n</aside>\n\n```javascript\nconst a = 1;\nconsole.log(a);\n```\n";
const SCRIPTY = `<p>keep me<script>window.__ran=1</script><img src=x onerror="window.__ran=1"><a href="javascript:window.__ran=1">bad link</a><iframe srcdoc="<script>parent.__ran=1</script>"></iframe><iframe src="https://evil.example/frame"></iframe><svg onload="window.__ran=1"></svg></p>`;

async function paste(name: Name, html: string, text: string, intoCode = false, query = "") {
  const o = await open(`${name}.html${query}`);
  await o.page.locator(".ed").click();
  if (intoCode) {
    await o.page.keyboard.type("/code");
    await o.page.getByRole("option").first().waitFor();
    await o.page.keyboard.press("Enter");
  }
  await o.page.evaluate(([html, text]) => {
    const data = new DataTransfer();
    if (html) data.setData("text/html", html);
    data.setData("text/plain", text!);
    document.activeElement!.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, [html, text]);
  await sleep(o.page, 700);
  const doc = await saved(o.page, name);
  const seen = await o.page.evaluate(() => {
    const root = document.querySelector(".ed")!;
    return {
      ran: Boolean((window as any).__ran),
      styled: [...root.querySelectorAll("[style*=color], [style*=font], [style*=background], font")].length,
      bad: [...root.querySelectorAll("[href],[src]")].map((e) => e.getAttribute("href") ?? e.getAttribute("src") ?? "").filter((v) => /^\s*javascript:|evil\.example/i.test(v)),
    };
  });
  const all = JSON.stringify(doc);
  await o.close();
  const found = (re: RegExp) => re.test(all);
  return {
    doc,
    ...seen,
    errors: o.errors,
    outline: outline(name, doc),
    junk: [found(/"(textColor|backgroundColor)":"(?!default)/) ? "colors stored" : "", found(/textStyle|fontFamily|fontSize|font-size|#ff0000/) ? "font/color stored" : "", seen.styled ? `${seen.styled} styled elements` : ""].filter(Boolean).join(", "),
    kept: Object.entries({ heading: /"type":"heading"/, bold: /"bold"(:true|\})/, italic: /"italic"(:true|\})/, link: /example\.com/, list: /bulletList/, code: /codeBlock/, callout: /"type":"callout"/ })
      .filter(([, re]) => found(re as RegExp))
      .map(([k]) => k)
      .join(" "),
  };
}

if (want("paste")) {
  const out: any = {};
  for (const name of EDITORS)
    out[name] = {
      gdocs: await paste(name, GDOCS, "Lesson heading\nPlain red bold italic a link\nfirst item\nsecond item"),
      notion: await paste(name, NOTION, NOTION_MD),
      scriptHtml: await paste(name, SCRIPTY, "keep me"),
      notionHtmlOnly: await paste(name, NOTION, "Notion text"),
      scriptText: await paste(name, "", "<script>window.__ran=1</script>"),
      tagText: await paste(name, "", "<div class=\"a\">Hello</div>"),
      tagTextRaw: await paste(name, "", "<div class=\"a\">Hello</div>", false, "?raw"),
      scriptTextRaw: await paste(name, "", "<script>window.__ran=1</script>", false, "?raw"),
      notionRaw: await paste(name, NOTION, NOTION_MD, false, "?raw"),
      tagTextInCode: await paste(name, "", "<div class=\"a\">Hello</div>", true),
    };
  results.paste = out;
  for (const key of ["gdocs", "notion", "notionHtmlOnly"]) {
    row(`Paste ${key}: junk styling`, out.tiptap[key].junk || "none", out.blocknote[key].junk || "none");
    row(`Paste ${key}: structure kept`, out.tiptap[key].kept, out.blocknote[key].kept);
    row(`Paste ${key}: blocks`, out.tiptap[key].outline, out.blocknote[key].outline);
  }
  for (const key of ["tagTextRaw", "scriptTextRaw"])
    row(`Library defaults (?raw): ${key === "tagTextRaw" ? "plain text <div>…</div>" : "plain text <script>…"}`, out.tiptap[key].outline || "(nothing: the text vanished)", out.blocknote[key].outline || "(nothing: the text vanished)");
  row("Library defaults (?raw): Notion paste keeps", out.tiptap.notionRaw.kept, out.blocknote.notionRaw.kept);
  for (const key of ["tagText", "tagTextInCode"])
    row(key === "tagText" ? 'Paste the plain text <div class="a">Hello</div>' : "  the same, into a code block", out.tiptap[key].outline || "(nothing: the text vanished)", out.blocknote[key].outline || "(nothing: the text vanished)");
  for (const key of ["scriptHtml", "scriptText"]) {
    const cell = (n: Name) => {
      const r = out[n][key];
      return `${r.ran ? "RAN" : "nothing ran"}${r.bad.length ? `, bad address kept: ${r.bad.join(" ")}` : ""}${r.errors.length ? `, error: ${r.errors[0]}` : ""}; → ${r.outline.slice(0, 120)}`;
    };
    row(`Paste ${key === "scriptHtml" ? "<script>/handlers as rich HTML" : "<script> as plain text"}`, cell("tiptap"), cell("blocknote"));
  }
}

// ---------- 8. accessibility ----------
if (want("a11y")) {
  const axe = readFileSync(new URL("node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
  const scan = async (page: Page) => {
    await page.addScriptTag({ content: axe });
    return page.evaluate(async () =>
      (await (window as any).axe.run(document, { resultTypes: ["violations"] })).violations.map((v: any) => `${v.id} [${v.impact}] ×${v.nodes.length} ${v.nodes[0].target.join(" ")}${v.id.startsWith("aria") ? ` (${v.nodes[0].any.concat(v.nodes[0].all, v.nodes[0].none).map((c: any) => c.message).join(" ")})` : ""}`),
    );
  };
  const out: any = {};
  for (const name of EDITORS) {
    out[name] = {};
    const d = make[name];
    const doc = d.doc([d.heading("A heading"), d.p("A paragraph"), d.callout("A callout"), d.code("code()"), d.image(IMAGE), d.li("item"), d.link("https://example.com"), d.p("end")]);
    for (const scheme of ["light", "dark"] as const) {
      const o = await open(`${name}.html`, { name, doc }, { colorScheme: scheme, bypassCSP: true, reducedMotion: "reduce" });
      out[name][scheme] = await scan(o.page);
      await o.page.locator(".ed p", { hasText: "end" }).last().click();
      await o.page.keyboard.press("End");
      await o.page.keyboard.press("Enter");
      await o.page.keyboard.type("/");
      await o.page.getByRole("option").first().waitFor();
      await sleep(o.page);
      out[name][`${scheme} menu`] = await scan(o.page);
      await o.page.keyboard.press("ArrowDown");
      await sleep(o.page, 150);
      out[name].aria = await o.page.evaluate(() => {
        const box = document.querySelector("[role=listbox]")!;
        const focus = document.activeElement!;
        const active = focus.getAttribute("aria-activedescendant");
        return {
          focusRole: focus.getAttribute("role") ?? focus.tagName,
          listbox: box.getAttribute("aria-label") ?? box.getAttribute("aria-labelledby") ?? "(no name)",
          controls: focus.getAttribute("aria-controls"),
          activedescendant: active,
          pointsAtSelected: Boolean(active && document.getElementById(active)?.getAttribute("aria-selected") === "true"),
          expanded: focus.getAttribute("aria-expanded"),
        };
      });
      const cdp = await o.page.context().newCDPSession(o.page);
      const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as any;
      out[name].tree = nodes
        .filter((n: any) => ["textbox", "listbox", "option"].includes(n.role?.value))
        .map((n: any) => `${n.role.value}:${n.name?.value ?? ""}${(n.properties ?? []).filter((p: any) => ["selected", "activedescendant"].includes(p.name) && p.value.value !== false).map((p: any) => `[${p.name}]`).join("")}`);
      await o.close();
    }
  }
  results.a11y = out;
  for (const key of ["light", "dark", "light menu", "dark menu"]) row(`axe, ${key}`, out.tiptap[key].join("; ") || "0", out.blocknote[key].join("; ") || "0");
  const aria = (n: Name) => {
    const a = out[n].aria;
    return `listbox "${a.listbox}", options with aria-selected; focused ${a.focusRole}: aria-controls=${a.controls}, activedescendant ${a.pointsAtSelected ? "follows the active item" : `=${a.activedescendant}`}`;
  };
  row("/ menu for screen readers (not tried with a real one)", aria("tiptap"), aria("blocknote"));
}

// ---------- 9. undo / redo ----------
if (want("undo")) {
  const out: any = {};
  for (const name of EDITORS) {
    out[name] = {};
    for (const [label, q, text, address] of [["callout", "call", "inside", ""], ["image", "ima", "after", IMAGE]] as const) {
      const o = await open(`${name}.html`);
      const k = o.page.keyboard;
      const pause = () => sleep(o.page, 800);
      await o.page.locator(".ed").click();
      await k.type("before");
      await k.press("Enter");
      await pause();
      await k.type(`/${q}`);
      await o.page.getByRole("option").first().waitFor();
      await pause();
      await k.press("Enter");
      if (address) {
        await o.page.getByRole("dialog").locator("input").fill(address);
        await pause();
        await k.press("Enter");
      }
      await pause();
      await k.type(text);
      await pause();
      const end = outline(name, await saved(o.page, name));
      const steps: string[] = [];
      while (steps.length < 8) {
        await k.press("Control+z");
        await sleep(o.page, 400);
        steps.push(outline(name, await saved(o.page, name)));
        if (/^(paragraph ?)*$/.test(steps.at(-1)!)) break;
      }
      for (let i = 0; i < steps.length; i++) await k.press("Control+y");
      await sleep(o.page, 500);
      const redone = outline(name, await saved(o.page, name));
      out[name][label] = { end, steps, redone, ok: redone === end, errors: o.errors };
      await o.close();
    }
  }
  results.undo = out;
  for (const label of ["callout", "image"]) {
    const cell = (n: Name) => {
      const r = out[n][label];
      return `${r.steps.map((s: string, i: number) => `${i + 1}: ${s || "(empty)"}`).join(" → ")}; redo restores: ${r.ok ? "yes" : `NO (${r.redone})`}`;
    };
    row(`Undo after "/" ${label}`, cell("tiptap"), cell("blocknote"));
  }
}

// ---------- 10. typing speed ----------
if (want("typing")) {
  const lesson = (name: Name) => {
    const d = make[name];
    const blocks: any[] = [];
    const words = "A page is a file the browser can read, and every part of it has a name. ";
    for (let i = 0; i < 300; i++) {
      blocks.push(i % 20 === 0 ? d.heading(`Part ${i}`) : i % 20 === 5 ? d.callout(words) : i % 20 === 10 ? d.code("const a = 1;\nconsole.log(a);") : i % 20 === 15 ? d.li(words) : d.p(i === 151 ? "TARGET " : words + words));
    }
    return d.doc(blocks);
  };
  const RUNS = 3;
  const out: any = {};
  for (const slow of [1, 4]) {
    for (let run = 0; run < RUNS; run++) {
      // Take turns going first, so neither always gets the warmer machine.
      for (const name of run % 2 ? [...EDITORS].reverse() : EDITORS) {
        const o = await open(`${name}.html`, { name, doc: lesson(name) });
        const cdp = await o.page.context().newCDPSession(o.page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
        await sleep(o.page, 1500);
        await o.page.getByText("TARGET", { exact: false }).first().click();
        await o.page.keyboard.press("End");
        await o.page.evaluate(() => {
          (window as any).__times = [];
          document.addEventListener("keydown", (e) => {
            const start = e.timeStamp;
            // The frame callback runs before the paint; a task queued from it runs just after.
            requestAnimationFrame(() => setTimeout(() => (window as any).__times.push(performance.now() - start)));
          }, true);
        });
        for (let i = 0; i < 50; i++) {
          await o.page.keyboard.press("abcdefgh "[i % 9] === " " ? "Space" : "abcdefgh "[i % 9]!);
          await sleep(o.page, 60);
        }
        await sleep(o.page, 800);
        const times: number[] = await o.page.evaluate(() => (window as any).__times);
        times.sort((a, b) => a - b);
        const typed = textOf(blocksOf(name, await saved(o.page, name)).find((b) => textOf(b).startsWith("TARGET")));
        ((out[`${name} x${slow}`] ??= []) as any[]).push({ n: times.length, median: times[Math.floor(times.length / 2)], worst: times.at(-1), typedOk: typed.length === "TARGET ".length + 50 });
        await o.close();
      }
    }
  }
  results.typing = out;
  for (const slow of [1, 4]) {
    const cell = (n: Name) => {
      const r = out[`${n} x${slow}`];
      return `median ${r.map((x: any) => x.median.toFixed(1)).join(" / ")} ms, worst ${r.map((x: any) => x.worst.toFixed(1)).join(" / ")} ms${r.every((x: any) => x.typedOk && x.n === 50) ? "" : " (keys LOST)"}`;
    };
    row(`Typing in 300 blocks, CPU ×1/${slow} (3 runs of 50 keys)`, cell("tiptap"), cell("blocknote"));
  }
}

// ---------- the official ways to show a lesson on a server ----------
if (want("official")) {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { createElement } = await import("react");
  const { renderToReactElement } = await import("@tiptap/static-renderer/pm/react");
  const { extensions } = await import("./src/tiptap/extensions");
  const { renderLesson } = await import("./src/tiptap/render");
  const { renderLesson: renderBlocks } = await import("./src/blocknote/render");
  const t = make.tiptap;
  const b = make.blocknote;
  const many = (d: (typeof make)[Name]) => d.doc(Array.from({ length: 300 }, (_, i) => (i % 3 === 0 ? d.callout("note") : i % 3 === 1 ? d.p("text") : d.video(VIDEO))));
  const time = async (f: () => unknown) => {
    const all: number[] = [];
    for (let i = 0; i < 20; i++) {
      const s = performance.now();
      await f();
      all.push(performance.now() - s);
    }
    return all.sort((x, y) => x - y)[10]!.toFixed(1);
  };
  const out: any = {};
  out.tiptapStatic = await time(() => renderToStaticMarkup(renderToReactElement({ extensions, content: many(t) as any }) as any));
  out.tiptapOwn = await time(() => renderToStaticMarkup(createElement("div", null, renderLesson(many(t)))));
  out.blocknoteOwn = await time(() => renderToStaticMarkup(createElement("div", null, renderBlocks(many(b)))));
  try {
    const { ServerBlockNoteEditor } = await import("@blocknote/server-util");
    const { schema } = await import("./src/blocknote/schema");
    const { getDocument } = await import("@blocknote/server-util/dom");
    const server = ServerBlockNoteEditor.create({ schema }, getDocument());
    out.serverUtil = await time(() => server.blocksToFullHTML(many(b) as any));
    out.serverUtilCases = {};
    for (const [label, build] of CASES) {
      const block = build(b);
      try {
        const html = await server.blocksToFullHTML((block === null ? { nonsense: true } : [b.p("keep me"), block]) as any);
        const bad = html.match(/(href|src)="\s*(javascript:|data:text)[^"]{0,40}|(href|src)="[^"]*evil\.example[^"]{0,20}/i)?.[0];
        out.serverUtilCases[label] = bad ? `left in HTML: ${bad}` : "no bad address in HTML";
      } catch (e) {
        out.serverUtilCases[label] = `throws: ${String(e).split("\n")[0]!.slice(0, 90)}`;
      }
    }
    out.fullHtmlSample = await server.blocksToFullHTML([b.callout("A note"), b.video(VIDEO)] as any);
    out.lossyHtmlSample = await server.blocksToHTMLLossy([b.callout("A note"), b.video(VIDEO)] as any);
  } catch (e) {
    out.serverUtil = `failed: ${String(e).split("\n")[0]}`;
  }
  // Tiptap's own YouTube extension, for the record (the trial stores only an id in its own node).
  const yt: any = await import("@tiptap/extension-youtube");
  out.officialYoutube = Object.fromEntries(
    ["https://youtu.be/dQw4w9WgXcQ", "https://vimeo.com/1", "https://evil.example/?u=youtube.com/watch?v=x", "https://youtube.com.evil.example/watch?v=x", "javascript:alert(1)//youtube.com/x"].map((u) => [
      u,
      yt.getEmbedUrlFromYoutubeUrl?.({ url: u, nocookie: true }) ?? (yt.isValidYoutubeUrl ? String(yt.isValidYoutubeUrl(u)) : "not exported"),
    ]),
  );
  results.official = out;
  row("Server render of 300 blocks, own renderer (median of 20)", `${out.tiptapOwn} ms`, `${out.blocknoteOwn} ms`);
  row("Server render, the library's own way (median of 20)", `static-renderer ${out.tiptapStatic} ms (React elements)`, `server-util blocksToFullHTML ${out.serverUtil} ms (HTML string)`);
  if (out.serverUtilCases) for (const [label] of CASES) row(`server-util, hostile: ${label}`, "see static renderer rows", out.serverUtilCases[label]);
}

await browser.close();
writeFileSync(new URL(`results${wanted.length ? `-${wanted.join("-")}` : ""}.json`, import.meta.url), JSON.stringify(results, null, 1));
const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
console.log(["| Measured | Tiptap | BlockNote |", "|---|---|---|", ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n"));
