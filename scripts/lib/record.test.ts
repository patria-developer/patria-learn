import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { pushReminder, recordRelease } from "./record";

// Git gives these to its hooks, and the hooks run this test. Without this, it would write to the real project.
for (const name of Object.keys(process.env)) if (name.startsWith("GIT_")) delete process.env[name];

let folder: string;
const git = (...args: string[]) => spawnSync("git", args, { cwd: folder, encoding: "utf8" }).stdout.trim();

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "patria-record-"));
  git("init", "--quiet");
  git("config", "user.name", "test");
  git("config", "user.email", "test@localhost");
  git("config", "core.hooksPath", "hooks");
  for (const path of ["docs/next-release", "hooks"]) mkdirSync(join(folder, path), { recursive: true });
  writeFileSync(join(folder, "docs/changes.md"), "# Changes\n");
  writeFileSync(join(folder, "docs/next-release/README.md"), "# Notes\n");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

test("a release ends with a commit and a tag", () => {
  expect(recordRelease(folder, "0.2.0")).toEqual([]);
  expect(git("log", "-1", "--format=%s")).toBe("Release 0.2.0");
  expect(git("tag")).toBe("v0.2.0");
});

test("with a copy elsewhere, it says to push with the tags, and that push takes them along", () => {
  recordRelease(folder, "0.2.0");
  expect(pushReminder(folder)).toBeUndefined();
  const elsewhere = join(folder, "elsewhere.git");
  git("init", "--quiet", "--bare", elsewhere);
  git("remote", "add", "origin", elsewhere);
  expect(pushReminder(folder)).toContain("git push --follow-tags");
  // --follow-tags only takes annotated tags, which a release makes.
  git("push", "--quiet", "--follow-tags", "origin", "HEAD:main");
  expect(git("--git-dir", elsewhere, "tag")).toBe("v0.2.0");
});

test("when Git refuses the commit, it names the tag as still to do too", () => {
  writeFileSync(join(folder, "hooks/pre-commit"), "#!/bin/sh\nexit 1\n");
  chmodSync(join(folder, "hooks/pre-commit"), 0o755);
  const left = recordRelease(folder, "0.2.0");
  expect(left).toHaveLength(2);
  expect(left[0]).toMatch(/^git commit .*"Release 0\.2\.0"/);
  expect(left[1]).toBe('git tag --annotate v0.2.0 --message "Release 0.2.0"');
  expect(git("tag")).toBe("");
});
