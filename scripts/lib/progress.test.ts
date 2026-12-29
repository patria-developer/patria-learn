import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseProgress } from "./progress";

const list = (...lines: string[]) => ["# Progress", "", "## M0. Foundation", "", "It runs.", "", ...lines].join("\n");
const states = (md: string) => parseProgress(md).milestones.flatMap((m) => m.features.map((f) => [f.id, f.state, f.detail]));

test("a feature is to do, doing or done by its box and its line", () => {
  const md = list(
    "- [x] **F1** Docs",
    "  - Proof: 18 links open.",
    "- [ ] **F2** Board",
    "  - Next: draw the columns.",
    "- [ ] **F3** Kit",
  );
  expect(states(md)).toEqual([
    ["F1", "done", "18 links open."],
    ["F2", "doing", "draw the columns."],
    ["F3", "todo", undefined],
  ]);
  expect(parseProgress(md).problems).toEqual([]);
  expect(parseProgress(md).milestones[0]).toMatchObject({ id: "M0", name: "Foundation", goal: "It runs." });
});

test.each([
  ["ticked without proof", ["- [x] **F1** Docs"], "no \"Proof:\" line"],
  ["ticked with an empty proof", ["- [x] **F1** Docs", "  - Proof:   "], "no \"Proof:\" line"],
  ["ticked with a next step", ["- [x] **F1** Docs", "  - Proof: ran it.", "  - Next: more."], "still has a \"Next:\""],
  ["proof without a tick", ["- [ ] **F1** Docs", "  - Proof: ran it."], "isn't ticked"],
  ["doing with an empty next step", ["- [ ] **F1** Docs", "  - Next:"], "empty \"Next:\""],
  ["the same feature twice", ["- [ ] **F1** Docs", "- [ ] **F1** Docs"], "twice"],
  ["a feature without an id", ["- [ ] Docs"], "write a feature as"],
  ["a capital X", ["- [X] **F1** Docs", "  - Proof: ran it."], "write a feature as"],
  ["an indented feature", ["  - [x] **F1** Docs"], "write a feature as"],
  ["a stray line", ["- [ ] **F1** Docs", "  - Blocked by F2"], "only \"Next:\" and \"Proof:\""],
])("says what's wrong: %s", (_, lines, message) => {
  expect(parseProgress(list(...lines)).problems.join("\n")).toContain(message);
});

test("an empty file is a problem, not an empty board", () => {
  expect(parseProgress("# Progress\n").problems).toEqual(["no features found"]);
});

test("works with Windows line endings", () => {
  const md = list("- [x] **F1** Docs", "  - Proof: ran it.").replaceAll("\n", "\r\n");
  expect(states(md)).toEqual([["F1", "done", "ran it."]]);
  expect(parseProgress(md).problems).toEqual([]);
});

test("the real list is fine", () => {
  const { problems, milestones } = parseProgress(readFileSync("docs/progress.md", "utf8"));
  expect(problems).toEqual([]);
  expect(milestones.map((m) => m.id)).toEqual(["M0", "M1", "M2", "M3", "M4", "M5", "M6", "M7", "M8", "M9", "M10"]);
});
