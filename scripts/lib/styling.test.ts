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
])("refuses %s", (_, source, words) => {
  expect(site(source)).toContain(words);
});

test("refuses a style sheet in the site", () => {
  expect(site("", "packages/web/src/app/page.module.css")).toContain("is a style sheet");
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
