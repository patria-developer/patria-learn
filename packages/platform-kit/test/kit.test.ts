import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { pageNumbers } from "../src/lib/page-numbers";
import { modeScript } from "../src/lib/page-mode";
import { themeColors } from "../src/lib/theme-colors";
import { cn } from "../src/lib/utils";
import { previews } from "../src/preview/previews";

const src = fileURLToPath(new URL("../src/", import.meta.url));
const parts = readdirSync(join(src, "parts"))
  .filter((file) => file.endsWith(".tsx"))
  .map((file) => file.slice(0, -4))
  .sort();

describe("parts", () => {
  test("every part has a preview with the same key, and no preview is left over", () => {
    expect(Object.keys(previews).sort()).toEqual(parts);
  });

  // Through the package's own name, the way the site imports it.
  test.each(parts)("%s can be imported as a part of the package", async (name) => {
    expect(Object.keys(await import(`@patria/platform-kit/parts/${name}`)).length).toBeGreaterThan(0);
  });

  test("tsc checks every part for className and style", () => {
    const checked = readFileSync(join(src, "../test/no-class-name.ts"), "utf8");
    expect(parts.filter((name) => !checked.includes(`& typeof import("../src/parts/${name}")`))).toEqual([]);
  });

  test("parts use the kit's link, which shows a slow click", () => {
    expect(parts.filter((name) => readFileSync(join(src, "parts", `${name}.tsx`), "utf8").includes('from "next/link"'))).toEqual([]);
  });
});

/** The page as the server sends it. Screen readers get this first, and on a slow connection for a long time. */
describe("before the page's code has loaded", () => {
  const attribute = (tag: string, name: string) => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
  const html = Object.entries(previews).map(([name, preview]) => [name, renderToStaticMarkup(createElement(preview))] as const);

  test.each(html)("every control in %s has a name", (_, markup) => {
    const tags = markup.match(/<[a-z][^>]*>/g) ?? [];
    const ids = new Set(tags.map((tag) => attribute(tag, "id")));
    const labelled = new Set(tags.filter((tag) => tag.startsWith("<label")).map((tag) => attribute(tag, "for")));
    for (const tag of tags) {
      for (const name of ["for", "aria-labelledby", "aria-describedby"]) {
        for (const id of attribute(tag, name)?.split(" ") ?? []) expect(ids, `${tag} points to a missing id`).toContain(id);
      }
      const isControl = /^<(input|textarea|select)\b/.test(tag) || /role="(combobox|radiogroup)"/.test(tag);
      if (!isControl || /aria-hidden="true"|type="hidden"|type="radio"/.test(tag)) continue;
      const named = attribute(tag, "aria-label") || attribute(tag, "aria-labelledby") || labelled.has(attribute(tag, "id") ?? "none");
      expect(Boolean(named), `${tag} has no name`).toBe(true);
    }
  });
  test("this looks at real controls", () => {
    expect(html.map(([, markup]) => markup).join("").match(/<(input|textarea)\b|role="combobox"/g)?.length).toBeGreaterThan(10);
  });
});

const tokens = readFileSync(join(src, "styles/tokens.css"), "utf8");
const colors = { light: new Map<string, string>(), dark: new Map<string, string>() };
for (const [, name, light, dark] of tokens.matchAll(/--([\w-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)/g)) {
  colors.light.set(name!, light!);
  colors.dark.set(name!, dark!);
}
for (const [, name, value] of tokens.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)) {
  colors.light.set(name!, value!);
  colors.dark.set(name!, value!);
}

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const mix = (a: number[], b: number[], share: number) => a.map((c, i) => c * share + b[i]! * (1 - share));

/** Text color first, then what it is written on. */
const pairs: [string, string][] = [
  ["foreground", "background"],
  ["foreground", "card"],
  ["foreground", "muted"],
  ["foreground", "selected"],
  ...["card", "popover", "primary", "secondary", "accent", "destructive", "code"].map((name): [string, string] => [`${name}-foreground`, name]),
  ...["background", "card", "popover", "muted"].map((on): [string, string] => ["muted-foreground", on]),
  ...["background", "card"].flatMap((on): [string, string][] => [["primary", on], ["destructive", on]]),
  ["destructive", "popover"],
  ["brand-white", "brand"],
  ["muted-foreground", "background"],
  ["brand-ink", "brand-sky"],
  ["brand-ink", "brand-white"],
  ["accent-foreground", "selected"],
  ["destructive", "destructive-soft"],
  ["success", "background"],
];

/** Text on a color the classes mix: [text, color mixed in, its share, what is underneath]. */
const mixed: [string, string, number, string][] = [
  // Button hovers.
  ["primary-foreground", "primary", 0.88, "foreground"],
  ["secondary-foreground", "secondary", 0.85, "foreground"],
  ["destructive-foreground", "destructive", 0.88, "foreground"],
  // The dangerous menu item, and a lesson being hovered in the sidebar.
  ["destructive", "destructive", 0.08, "popover"],
  ["foreground", "accent", 0.5, "muted"],
];

/** Edges of fields and the focus ring need 3:1, not 4.5. */
const edges: [string, string][] = [
  ...["card", "background", "popover"].map((on): [string, string] => ["input", on]),
  ["ring", "background"],
  ["ring", "card"],
  ...["card", "background"].map((on): [string, string] => ["outline", on]),
];

describe.each(["light", "dark"] as const)("contrast in %s", (mode) => {
  const color = (name: string) => {
    const value = colors[mode].get(name);
    if (!value) throw new Error(`tokens.css has no --${name}`);
    return channels(value);
  };

  test.each(pairs)("%s on %s is at least 4.5", (text, on) => {
    expect(contrast(color(text), color(on))).toBeGreaterThanOrEqual(4.5);
  });

  test.each(edges)("%s on %s is at least 3", (edge, on) => {
    expect(contrast(color(edge), color(on))).toBeGreaterThanOrEqual(3);
  });

  test.each(mixed)("%s on %s mixed %d with %s is at least 4.5", (text, top, share, under) => {
    expect(contrast(color(text), mix(color(top), color(under), share))).toBeGreaterThanOrEqual(4.5);
  });
});

test("a forced mode gets its own copy of every token", () => {
  const block = tokens.slice(tokens.indexOf(":root, .light, .dark {"));
  expect(tokens).toContain(":root, .light, .dark {");
  expect(block.match(/light-dark\(/g)?.length).toBe(tokens.match(/: light-dark\(|px light-dark\(/g)?.length);
});

/** The head of a page gets the script as text, where nothing else of the kit exists yet. */
test.each<[string, () => string | null, "light" | "dark"]>([
  ["nothing", () => null, "light"],
  ["dark", () => "dark", "dark"],
  ["light", () => "light", "light"],
  ["something else", () => "<b>", "light"],
  ["an error, because the browser keeps nothing", () => { throw new Error("SecurityError"); }, "light"],
])("the script in the head finds %s", (_, getItem, mode) => {
  const on = new Set<string>();
  const classList = { toggle: (name: string, want: boolean) => void (want ? on.add(name) : on.delete(name)) };
  const added: { name?: string; content?: string }[] = [];
  const document = { documentElement: { classList }, querySelector: () => null, createElement: () => ({}), head: { append: (tag: object) => added.push(tag) } };
  runInNewContext(modeScript, { document, localStorage: { getItem } });
  expect([...on]).toEqual(mode === "dark" ? ["dark"] : []);
  expect(added).toEqual([{ name: "theme-color", content: themeColors[mode] }]);
});

test("cn knows the six text sizes are not colors", () => {
  for (const size of ["meta", "ui", "read", "card-title", "h2", "title"]) {
    expect(cn(`text-${size}`, "text-muted-foreground")).toBe(`text-${size} text-muted-foreground`);
    expect(cn("text-ui", `text-${size}`)).toBe(`text-${size}`);
  }
  expect(cn("rounded-leaf", "rounded-leaf-cover")).toBe("rounded-leaf-cover");
  expect(cn("shadow-pop", "shadow-dialog")).toBe("shadow-dialog");
});

test("themeColors equals --background in tokens.css", () => {
  expect(themeColors).toEqual({ light: colors.light.get("background"), dark: colors.dark.get("background") });
});

const files = readdirSync(src, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(src, join(entry.parentPath, entry.name)).replaceAll("\\", "/"));

/** tokens.css is the one home for colors. theme-colors.ts copies two of them, checked above, and the
 *  icon file is read by the browser on its own, so it can't use them. */
const mayHoldColors = ["styles/tokens.css", "lib/theme-colors.ts", "icon.svg"];

const rules: [string, RegExp, string[]][] = [
  ["a dark: class", /(?<![\w-])dark:(?=[\w[!*-])/g, []],
  [
    "a Tailwind palette class",
    /(?<![\w-])(?:bg|text|border(?:-[trblxy])?|ring|fill|stroke|from|via|to|outline|decoration|shadow|accent|caret|divide|placeholder)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})(?![\w-])/g,
    [],
  ],
  ["a color code", /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|(?<![\w-])(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab)\(/gi, mayHoldColors],
];

test.each(rules)("the kit has no %s", (_, pattern, allowed) => {
  const found = files
    .filter((file) => !allowed.includes(file))
    .flatMap((file) => (readFileSync(join(src, file), "utf8").match(pattern) ?? []).map((match) => `${file}: ${match}`));
  expect(found).toEqual([]);
});

test("page numbers keep the ends and the neighbours", () => {
  expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
  expect(pageNumbers(1, 12)).toEqual([1, 2, null, 12]);
  expect(pageNumbers(4, 12)).toEqual([1, 2, 3, 4, 5, null, 12]);
  expect(pageNumbers(6, 12)).toEqual([1, null, 5, 6, 7, null, 12]);
  expect(pageNumbers(12, 12)).toEqual([1, null, 11, 12]);
});
