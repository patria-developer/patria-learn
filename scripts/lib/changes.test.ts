import { expect, test } from "vitest";
import { addRelease, isNewer } from "./changes";

const note = (text: string) => ({ file: "a.md", text });
const empty = "# Changes\n\nNewest first.\n\nNothing has been released yet.\n";

test("the first release replaces the line that says there is none", () => {
  expect(addRelease(empty, "0.1.0", "23 December 2026", [note("# F1. Docs\n\n- **New:** docs.\n"), note("# F2. Board\n")])).toBe(
    "# Changes\n\nNewest first.\n\n## 0.1.0, 23 December 2026\n\n### F1. Docs\n\n- **New:** docs.\n\n### F2. Board\n",
  );
});

test("a later release goes on top", () => {
  const first = addRelease(empty, "0.1.0", "1 January 2027", [note("# A")]);
  const second = addRelease(first, "0.2.0", "2 January 2027", [note("# B")]);
  expect(second.match(/^#+ .*/gm)).toEqual(["# Changes", "## 0.2.0, 2 January 2027", "### B", "## 0.1.0, 1 January 2027", "### A"]);
});

test("links still work from the new place", () => {
  const text = addRelease(empty, "0.1.0", "x", [note("# A\n\n[b](../design.md) [c](other.md) [d](https://x.dev) [e](#top)")]);
  expect(text).toContain("[b](design.md) c [d](https://x.dev) [e](#top)");
});

test("a link to a note keeps only its words, however it is written", () => {
  const text = addRelease(empty, "0.1.0", "x", [note("# A\n\n[b](../next-release/b.md) [c](./c.md#top) [](d.md)e [f](../next-release/README.md)")]);
  expect(text).toContain("\nb c e [f](next-release/README.md)\n");
});

test("compares versions by number, not by letter", () => {
  expect(isNewer("0.10.0", "0.9.9")).toBe(true);
  expect(isNewer("1.0.0", "0.9.9")).toBe(true);
  expect(isNewer("0.1.0", "0.1.0")).toBe(false);
  expect(isNewer("0.1.9", "0.2.0")).toBe(false);
});
