import { expect, test } from "vitest";
import { historyProblems, noteProblem, parseLog } from "./notes";

test.each([
  ["R1: catalog", ["packages/web/src/app/page.tsx", "docs/next-release/R1-catalog.md"]],
  ["Fix a word\n\nno note: only fixes a typo", ["docs/product.md"]],
  ["Fix a word\n\nNo note: typo\n\nCo-Authored-By: someone", ["docs/product.md"]],
])("accepts %j", (message, files) => {
  expect(noteProblem(message, files)).toBeUndefined();
});

test.each([
  ["R1: catalog", ["packages/web/src/app/page.tsx"], "has no note"],
  ["R1: catalog", ["docs/next-release/README.md"], "has no note"],
  ["R1: catalog", ["docs/next-release/pictures/a.md"], "has no note"],
  ["R1: catalog\n\nno note:", ["a.ts"], "not why"],
  ["R1: catalog\n\nno note: -", ["a.ts"], "not why"],
  ["R1: catalog\n\nthis has no note: sorry", ["a.ts"], "has no note"],
  ["R1: catalog\n# no note: in a comment of Git", ["a.ts"], "has no note"],
  ["R1: catalog\n# ------------------------ >8 ------------------------\nno note: inside the diff", ["a.ts"], "has no note"],
])("refuses %j", (message, files, words) => {
  expect(noteProblem(message, files)).toContain(words);
});

test("reads the git log, and a deleted note doesn't count", () => {
  const log = "\u0001abc\u0002Title\n\nBody\n\u0003\n\nA\tdocs/next-release/a.md\nR100\told.md\tnew.md\n\u0001def\u0002Other\n\u0003\n\nD\tdocs/next-release/a.md\n";
  expect(parseLog(log)).toEqual([
    { id: "abc", message: "Title\n\nBody\n", files: ["docs/next-release/a.md", "new.md"] },
    { id: "def", message: "Other\n", files: [] },
  ]);
});

const bad = (id: string) => ({ id, message: "Fix\n", files: ["a.ts"] });

test.each([
  "no note for 1ec914a: made before the hooks",
  "Later\n\nNo note for 1EC914AF00: made before the hooks",
])("a later commit makes up for a missing note with %j", (messages) => {
  expect(historyProblems([bad("1ec914af00aa")], messages)).toEqual([]);
});

test.each([
  "no note for 1ec914: too short an id",
  "no note for 1ec914a:",
  "no note for 1ec914a: -",
  "no note for 2222222: another commit",
  "this says no note for 1ec914a: in a sentence",
])("but not with %j", (messages) => {
  expect(historyProblems([bad("1ec914af00aa")], messages)).toEqual([expect.stringContaining('"no note for 1ec914a: <why')]);
});
