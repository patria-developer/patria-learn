import { expect, test } from "vitest";
import { kitProblems, siteProblems } from "./styling";

const site = (source: string, file = "packages/web/src/app/page.tsx") => siteProblems(file, source).join("\n");
const kit = (source: string) => kitProblems("packages/platform-kit/src/parts/card.tsx", source).join("\n");

test("a page made of kit parts is fine", () => {
  const page = `
    import { Button, Page } from "@patria/platform-kit";
    import Link from "next/link";
    import { Suspense } from "react";
    import { CourseList } from "./course-list";
    import * as kit from "@patria/platform-kit";
    const { className } = readSomething();
    const share = new Intl.NumberFormat("en", { style: "percent" });
    const link = "/courses#add";
    export default () => <html lang="en"><body><Suspense><Page name="catalog"><Button tone="primary">Read #1</Button><kit.Card /><CourseList /><Link href="/">Home</Link></Page></Suspense></body></html>;
  `;
  expect(site(page)).toBe("");
});

test("a page may name its tab", () => {
  expect(site(`export default () => <title>Patria Learn</title>;`)).toBe("");
});

test.each([
  ["a class name", `<Button className="mt-4" />`, "sets className"],
  ["a class name through a spread", `<Button {...{ className: "mt-4" }} />`, "sets className"],
  ["a quoted class name", `<Button {...{ "className": "mt-4" }} />`, "sets className"],
  ["a class name set later", `(props.className = "mt-4")`, "sets className"],
  ["an inline style", `<Button style={{ marginTop: 4 }} />`, "sets style"],
  ["an inline style through a variable", `<Button {...{ style: look }} />`, "sets style"],
  ["a home-made button", `<button>Go</button>`, "plain <button>"],
  ["a plain div", `<div>Go</div>`, "plain <div>"],
  ["a drawing", `<svg viewBox="0 0 1 1" />`, "plain <svg>"],
  ["a style tag", `<style>{"a{}"}</style>`, "plain <style>"],
  ["createElement", `React.createElement("button", null, "Go")`, "plain <button>"],
  ["raw HTML", `<Text dangerouslySetInnerHTML={{ __html: x }} />`, "dangerouslySetInnerHTML"],
  ["a hex color", `<Cover color="#fff" />`, "color code"],
  ["a long hex color", `({ themeColor: "#4254A6" })`, "color code"],
  ["a color in a template", "`1px solid #4254a6`", "color code"],
  ["a color list", `"#fff, #000"`, "color code"],
  ["a shadow with a size in a hole", "`0 0 ${size}px #000`", "color code"],
  ["a color with a hole after it", "`#4254a6${alpha}`", "color code"],
  ["a gradient", `"linear-gradient(to right, #fff 0%, rgb(0 0 0 / 50%) 100%)"`, "color code"],
  ["a mix of colors", `"color-mix(in oklab, var(--a) 50%, white)"`, "color code"],
  ["the css attribute", `<Button css="margin: 0" />`, "sets css"],
  ["a computed class name", `<Button {...{ ["class" + "Name"]: "mt-4" }} />`, "sets className"],
  ["a class name from a constant key", `() => { const key = "className"; props[key] = "mt-4"; }`, "sets className"],
  ["a style in a variable that is spread", `() => { const props = { style: look }; return <Button {...props} />; }`, "sets style"],
  ["a style set on spread props", `() => { props.style = look; return <Button {...props} />; }`, "sets style"],
  ["a style through createElement", `createElement(Button, { style: look })`, "sets style"],
  ["a tag in a variable", `() => { const Box = "section"; return <Box />; }`, "plain <section>"],
  ["a tag chosen by a condition", `() => { const Box = wide ? "article" : "aside"; return <Box />; }`, "plain <article>"],
  ["a tag as a default", `({ as: Box = "nav" }) => <Box />`, "plain <nav>"],
  ["createElement with a variable", `() => { const tag = "button"; return createElement(tag); }`, "plain <button>"],
  ["a style on an element", `(el.style.color = "red")`, "sets style"],
  ["a whole style on an element", `(el.style = "color: red")`, "sets style"],
  ["setProperty", `el.style.setProperty("color", "red")`, "sets style"],
  ["classList", `el.classList.add("a")`, "uses .classList"],
  ["innerHTML", `(el.innerHTML = x)`, "uses .innerHTML"],
  ["outerHTML", `(el.outerHTML = x)`, "uses .outerHTML"],
  ["insertAdjacentHTML", `el.insertAdjacentHTML("beforeend", x)`, "uses .insertAdjacentHTML"],
  ["cssText", `(sheet.cssText = x)`, "uses .cssText"],
  ["rgb", `({ a: "rgb(1 2 3)" })`, "color code"],
  ["oklch", `({ a: "oklch(0.5 0.1 200)" })`, "color code"],
])("refuses %s", (_, code, words) => {
  expect(site(`export const x = ${code};`)).toContain(words);
});

test.each([
  ["icons", `import { Plus } from "lucide-react"; export const x = <Plus />;`, "shows <Plus> from lucide-react"],
  ["parts of another library", `import * as Dialog from "@base-ui/react"; export const x = <Dialog.Root />;`, "shows <Dialog> from @base-ui/react"],
  ["its own style sheet", `import "./page.css";`, "loads the style sheet"],
  ["a style module", `import styles from "./page.module.css";`, "loads the style sheet"],
  ["a font", `import { Inter } from "next/font/google";`, "loads a font"],
  ["a font package", `import "@fontsource-variable/inter";`, "loads a font"],
  ["a PostCSS file", `import "./page.pcss";`, "loads the style sheet"],
  ["a style sheet as text", `import css from "./page.pcss?inline";`, "loads the style sheet"],
  ["the kit's style sheet as text", `import css from "@patria/platform-kit/styles.css?inline";`, "loads the style sheet"],
])("refuses %s", (_, source, words) => {
  expect(site(source)).toContain(words);
});

test("refuses a style sheet in the site", () => {
  expect(site("", "packages/web/src/app/page.module.css")).toContain("is a style sheet");
  expect(site("", "packages/web/src/app/page.pcss")).toContain("is a style sheet");
  expect(site("", "packages/web/src/app/page.mdx")).toContain("is an .mdx file");
});

test.each([
  ["an issue number in a sentence", `"See issue #123 for details"`],
  ["a lesson number in a template", "`Lesson #100 of ${n}`"],
  ["a link to #add", `<Link href="#add">Add</Link>`],
  ["a link to #fee", `<Link href={open ? "#fee" : "#add"}>Fee</Link>`],
  ["a link in data", `({ href: "#bad" })`],
  ["a sentence about rgb", `"In CSS you write rgb(255 0 0)"`],
  ["a lab", `"The lab(s) are open"`],
  ["a schema", `z.object({ style: z.enum(["a", "b"]) })`],
  ["a database column", `pgTable("t", { style: text() })`],
  ["a number format", `<Text>{new Intl.NumberFormat("en", { style }).format(n)}</Text>`],
  ["a row", `{ const row = { style: input.style }; row.style = input.style; return save(row); }`],
  ["a computed tag that is a part", `{ const Box = Card; return <Box />; }`],
  ["the page's own tags", `{ const Root = "html"; return <Root />; }`],
])("accepts %s", (_, code) => {
  expect(site(`export const x = () => ${code.startsWith("{") ? code : `(${code})`};`)).toBe("");
});

test("the kit's own style sheet is the one that may be loaded", () => {
  expect(site(`import "@patria/platform-kit/styles.css";`)).toBe("");
});

test("says where the problem is", () => {
  expect(site("const a = 1;\nexport const x = <div />;")).toMatch(/^packages\/web\/src\/app\/page\.tsx:2 /);
});

test("a file that can't be read is a problem, not a pass", () => {
  expect(site("export const x = <Button")).toContain("can't be read");
});

test("the kit may style, and nothing else", () => {
  expect(kit(`import Link from "next/link"; import { cn } from "../lib/cn"; export const Card = () => <div className="p-4"><Link href="/">a</Link></div>;`)).toBe("");
  expect(kit(`import { db } from "@patria/web/db";`)).toContain("never depends on the site");
  expect(kit(`export { db } from "../../../web/src/db";`)).toContain("never depends on the site");
  expect(kit(`import { cookies } from "next/headers";`)).toContain("only next/link");
  expect(kit(`import { readFileSync } from "node:fs";`)).toContain("never loads data");
  expect(kit(`fetch("/api");`)).toContain("never loads data");
  expect(kit(`new WebSocket("wss://x");`)).toContain("never loads data");
  expect(kit(`"use server";`)).toContain("never loads data");
});

test.each([
  ["not-dark:", `"not-dark:bg-card"`, "light or dark by hand"],
  ["a media query in a class", `"[@media(prefers-color-scheme:dark)]:hidden"`, "light or dark by hand"],
  ["a named color", `"bg-[red]"`, "names a color"],
  ["a named color in a template", "`p-2 text-[white]/50 ${a}`", "names a color"],
  ["a named color as a property", `"[color:rebeccapurple]"`, "names a color"],
  ["a text size in pixels", `"p-2 pointer-coarse:text-[13px]"`, "sets the size of text in pixels"],
  ["a text size in pixels, named", `"text-[length:13px]"`, "sets the size of text in pixels"],
  ["a text size in pixels, as a property", `"[font-size:13px]"`, "sets the size of text in pixels"],
  ["a text size between two in pixels", `"text-[clamp(13px,2vw,20px)]"`, "sets the size of text in pixels"],
  ["globalThis.fetch", `globalThis.fetch("/api")`, "calls fetch"],
  ["window.fetch", `window["fetch"]("/api")`, "calls fetch"],
])("the kit may not use %s", (_, code, words) => {
  expect(kit(`export const x = () => ${code};`)).toContain(words);
});

test.each(["axios", "swr", "swr/mutation", "fs", "fs/promises", "pg", "drizzle-orm/pg-core"])("the kit may not import %s", (path) => {
  expect(kit(`import x from "${path}";`)).toContain("never loads data");
});

test("only tokens.css asks which mode the reader wants", () => {
  const css = "@media (prefers-color-scheme: dark) { a { color: red } }";
  expect(kitProblems("packages/platform-kit/src/styles/index.css", css).join()).toContain("prefers-color-scheme");
  expect(kitProblems("packages/platform-kit/src/styles/tokens.css", css)).toEqual([]);
  expect(kitProblems("packages/platform-kit/src/styles/index.css", "/* no prefers-color-scheme here */")).toEqual([]);
});

test("text grows with the size a reader set, except in a picture", () => {
  expect(kitProblems("packages/platform-kit/src/styles/index.css", "body { font: 400 16px/1.6 var(--font-sans) }").join()).toContain("size of text in pixels");
  expect(kitProblems("packages/platform-kit/src/styles/index.css", "@theme { --text-sm: 13px; }").join()).toContain("size of text in pixels");
  expect(kitProblems("packages/platform-kit/src/styles/index.css", "body { font: 400 var(--text-ui)/1.6 var(--font-sans); margin: 4px }")).toEqual([]);
  expect(kitProblems("packages/platform-kit/src/parts/share-picture.tsx", `export const x = "text-[40px]";`)).toEqual([]);
});

test.each(["text-sm", "pointer-coarse:text-base", "@xl:text-lg", "text-2xl", "text-[0.8rem]", "text-[2em]", "text-[length:var(--x)]", "text-[clamp(1rem,2vw,2rem)]", "[font-size:0.9em]"])(
  "the kit has six text sizes, so not %s",
  (size) => {
    expect(kit(`export const x = "p-2 ${size}";`)).toContain("outside the six");
  },
);

test("the six sizes, colors and inherited sizes are fine", () => {
  expect(kit(`export const x = "text-meta text-ui text-read text-card-title text-h2 text-title text-left text-primary text-[var(--card)] [font-size:inherit]";`)).toBe("");
});

test("a style sheet takes its sizes from the six", () => {
  const sheet = (css: string) => kitProblems("packages/platform-kit/src/styles/index.css", css).join();
  expect(sheet("body { font: 400 1rem/1.6 var(--font-sans) }")).toContain("outside the six");
  expect(sheet("h1 { font-size: 2em }")).toContain("outside the six");
  expect(sheet("@theme { --text-sm: 0.875rem; }")).toContain("outside the six");
  expect(sheet("@theme { --text-*: initial; --text-card-title: 1.25rem; --text-card-title--line-height: 1.25 } body { font: 400 var(--text-ui)/1.5 var(--font-sans) }")).toBe("");
});

test("the kit may use brackets for sizes and its own colors", () => {
  expect(kit(`export const x = "px-[9px] bg-[var(--card)] rounded-[22%] grid-cols-[auto_1fr] dark:hidden";`)).toBe("");
});
