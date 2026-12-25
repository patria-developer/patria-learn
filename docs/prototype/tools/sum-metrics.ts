/** Adds up shots/metrics.json: how many different values the site really uses. `bun docs/prototype/tools/sum-metrics.ts` */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { shots } from "./lib";

const all = JSON.parse(readFileSync(join(shots, "metrics.json"), "utf8")) as Record<string, any>;
const kinds = ["size", "weight", "lineHeight", "radius", "shadow", "gap", "padding", "motion", "textColor", "fill"] as const;
const out: Record<string, any> = {};
for (const scope of ["site", "kit"]) {
  for (const mode of ["light", "dark"]) {
    for (const kind of kinds) {
      const sum = new Map<string, { n: number; pages: Set<string>; eg: string }>();
      for (const [key, page] of Object.entries(all)) {
        const [name, width, m] = key.split("|");
        if (m !== mode || (name === "kit") !== (scope === "kit")) continue;
        if ((kind === "textColor" || kind === "fill") ? width !== "desk" : false) continue;
        for (const [value, { n, eg }] of Object.entries(page[kind] as Record<string, { n: number; eg: string }>)) {
          const row = sum.get(value) ?? { n: 0, pages: new Set(), eg: `${eg} on ${name}` };
          row.n += n;
          row.pages.add(name!);
          sum.set(value, row);
        }
      }
      if (mode === "dark" && kind !== "textColor" && kind !== "fill" && kind !== "shadow") continue;
      out[`${scope}.${mode}.${kind}`] = [...sum].sort((a, b) => b[1].n - a[1].n).map(([value, row]) => ({ value, n: row.n, pages: row.pages.size, eg: row.eg }));
    }
  }
}
const low = new Map<string, any>();
const small = new Map<string, any>();
const lines: any[] = [];
for (const [key, page] of Object.entries(all)) {
  for (const each of page.lowContrast) {
    const id = `${each.color} on ${each.on} ${each.size}/${each.weight}`;
    const row = low.get(id) ?? { ...each, where: new Set() };
    row.where.add(key);
    low.set(id, row);
  }
  for (const each of page.small) {
    const id = `${each.eg} ${each.w}x${each.h}`;
    const row = small.get(id) ?? { ...each, where: new Set() };
    row.where.add(key.split("|")[0]);
    small.set(id, row);
  }
  if (key.endsWith("light")) for (const each of page.measureCh) lines.push({ ...each, where: key });
}
out.lowContrast = [...low.values()].map((row) => ({ ...row, where: [...row.where].slice(0, 4), places: row.where.size })).sort((a, b) => a.ratio - b.ratio);
out.small = [...small.values()].map((row) => ({ ...row, where: [...row.where].slice(0, 4) }));
out.longLines = lines.sort((a, b) => b.ch - a.ch).slice(0, 12);
out.heights = Object.fromEntries(Object.entries(all).filter(([key]) => key.endsWith("light")).map(([key, page]) => [key, page.height]));
out.status = Object.fromEntries(Object.entries(all).filter(([key]) => key.endsWith("desk|light")).map(([key, page]) => [key.split("|")[0], `${page.status} ${page.ends} "${page.title}" h1="${page.h1}"`]));
writeFileSync(join(shots, "summary.json"), JSON.stringify(out, null, 1));
for (const [key, rows] of Object.entries(out)) {
  if (!Array.isArray(rows) || !key.includes(".")) continue;
  console.log(`\n${key}: ${rows.length} different`);
  for (const row of rows.slice(0, 40)) console.log(`  ${String(row.n).padStart(6)}  ${row.pages} pages  ${row.value}   e.g. ${row.eg}`);
}
console.log("\nlow contrast:", out.lowContrast.length);
for (const row of out.lowContrast.slice(0, 30)) console.log(`  ${row.ratio}  ${row.color} on ${row.on} ${row.size}/${row.weight} "${row.text}" ${row.places} places, e.g. ${row.where[0]}`);
console.log("\nsmall targets:", out.small.length);
for (const row of out.small.slice(0, 30)) console.log(`  ${row.w}x${row.h} ${row.eg} ${row.where.join(",")}`);
console.log("\nlongest lines:");
for (const row of out.longLines) console.log(`  ${row.ch} letters a line: ${row.eg} ${row.where}`);
console.log("\nstatus:");
for (const [name, value] of Object.entries(out.status)) console.log(`  ${name}: ${value}`);
