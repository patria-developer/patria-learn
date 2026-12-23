import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";

// Windows doesn't mind, but Linux won't start a script that isn't marked in Git.
test("the Git hooks and the release script can be run on Linux", () => {
  const { stdout } = spawnSync("git", ["ls-files", "--stage", ".githooks", "deploy/*.sh"], { encoding: "utf8" });
  const files = stdout.trim().split("\n").map((line) => ({ mode: line.slice(0, 6), path: line.split("\t")[1] }));
  expect(files.length).toBeGreaterThanOrEqual(3);
  expect(files.filter(({ mode }) => mode !== "100755")).toEqual([]);
});
