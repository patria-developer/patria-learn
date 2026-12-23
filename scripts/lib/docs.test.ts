import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { agentsProblems, linkProblems } from "./docs";

const root = mkdtempSync(join(tmpdir(), "patria-docs-"));
const write = (path: string, text: string) => writeFileSync(join(root, path), text);
beforeAll(() => {
  mkdirSync(join(root, "docs/next-release"), { recursive: true });
  for (const path of ["AGENTS.md", "docs/a b.md", "docs/next-release/README.md", "docs/next-release/x.md"]) write(path, "# x\n");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** What is wrong with `text`, written as the file `path`. */
function problems(path: string, text: string) {
  write(path, text);
  return linkProblems([path], root);
}

test("finds links that lead nowhere", () => {
  expect(problems("docs/b.md", "[a](gone.md) [b](a%20b.md#top) [c](../AGENTS.md) [d](https://x.dev) [e](#top)")).toEqual([
    "docs/b.md links to gone.md, which doesn't exist. Fix the link",
  ]);
});

test("doesn't read links inside code", () => {
  expect(problems("docs/b.md", "```\n[a](gone.md)\n```\n\nWrite `[a](gone.md)` like that.\n")).toEqual([]);
});

test.each([
  ["docs/b.md", "next-release/x.md"],
  ["docs/b.md", "next-release/x.md#top"],
  ["AGENTS.md", "docs/next-release/x.md"],
  ["docs/next-release/README.md", "x.md"],
  ["docs/next-release/x.md", "../next-release/x.md"],
])("in %s, refuses a link to a note: %s", (file, link) => {
  expect(problems(file, `[a](${link})`)).toEqual([expect.stringContaining("a note that the next release deletes")]);
});

test.each([
  ["docs/b.md", "next-release/"],
  ["docs/b.md", "next-release"],
  ["docs/b.md", "next-release/README.md"],
  ["docs/next-release/x.md", "x.md"],
  ["docs/next-release/x.md", "README.md"],
])("in %s, takes a link that survives a release: %s", (file, link) => {
  expect(problems(file, `[a](${link})`)).toEqual([]);
});

test("AGENTS.md stays under 150 lines", () => {
  expect(agentsProblems("line\n".repeat(149))).toEqual([]);
  expect(agentsProblems("line\n".repeat(150))).toEqual([expect.stringContaining("has 150 lines")]);
});
