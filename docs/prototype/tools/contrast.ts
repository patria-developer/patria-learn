/** Contrast of the color pairs in tokens.css, and line lengths on reading pages. `bun docs/prototype/tools/contrast.ts` */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { here, shots } from "./lib";
const css = readFileSync(join(here, "../../packages/platform-kit/src/styles/tokens.css"), "utf8");
const tokens: Record<string, [string, string]> = {};
for (const m of css.matchAll(/--([a-z-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)/g)) tokens[m[1]!] = [m[2]!, m[3]!];
tokens.brand = ["#4254a6", "#4254a6"]; tokens.sky = ["#24b9fd", "#24b9fd"]; tokens.white = ["#ffffff", "#ffffff"];
const lum = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return ((x! + 0.05) / (y! + 0.05)).toFixed(2); };
const pairs: [string, string, string][] = [
  ["foreground", "background", "text on the page"], ["muted-foreground", "background", "grey text on the page"], ["muted-foreground", "card", "grey text on a card"], ["muted-foreground", "muted", "grey text on the filter column"],
  ["primary", "background", "link on the page"], ["primary-foreground", "primary", "words on the main button"], ["accent-foreground", "accent", "picked filter, callout"], ["secondary-foreground", "secondary", "soft badge"],
  ["destructive", "background", "error text"], ["destructive-foreground", "destructive", "red button"], ["border", "background", "card edge on the page"], ["border", "card", "line inside a card"], ["card", "background", "card against the page"], ["muted", "background", "filter column against the page"],
  ["input", "card", "field edge"], ["outline", "card", "outline button edge"], ["white", "sky", "white on sky"], ["brand", "sky", "indigo on sky"], ["white", "brand", "white on indigo"], ["foreground", "sky", "ink on sky"],
];
for (const [a, b, what] of pairs) console.log(`${what.padEnd(34)} ${a} on ${b}: light ${ratio(tokens[a]![0], tokens[b]![0])}  dark ${ratio(tokens[a]![1], tokens[b]![1])}`);
const all = JSON.parse(readFileSync(join(shots, "metrics.json"), "utf8"));
for (const key of ["lesson|wide|light", "lesson|desk|light", "lesson|phone|light", "privacy|desk|light", "course|desk|light"]) {
  const page = all[key];
  console.log(key, "letters a line:", page.measureCh.map((m: any) => m.ch).join(", ") || "none measured", "| sizes:", Object.entries(page.size).map(([v, r]: any) => `${v}×${r.n}`).join(" "));
}
const perPage = Object.entries(all).filter(([k]) => k.endsWith("desk|light")).map(([k, p]: any) => `${k.split("|")[0]}: ${Object.keys(p.size).length} sizes, ${Object.keys(p.radius).length} corners`);
console.log(perPage.join("\n"));
