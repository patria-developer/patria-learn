import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fetchTags, planVersion, pushReminder, recordVersion, tagsOf, type Plan } from "./record";

// Git gives these to its hooks, and the hooks run this test. Without this, it would write to the real project.
for (const name of Object.keys(process.env)) if (name.startsWith("GIT_")) delete process.env[name];

let folder: string;
const git = (...args: string[]) => spawnSync("git", args, { cwd: folder, encoding: "utf8" }).stdout.trim();
const write = (path: string, text: string) => writeFileSync(join(folder, path), text);
/** A commit that brings a note, as every change does. */
function change(name: string) {
  write(`docs/next-release/${name}.md`, `# ${name}. A change\n\n- **New:** ${name}.\n`);
  write(`${name}.txt`, `${name}\n`);
  git("add", "--all");
  git("commit", "--quiet", "--message", name);
}
const plan = (wanted: string) => planVersion(folder, wanted) as Plan;
const cut = (wanted: string) => recordVersion(folder, plan(wanted), "1 January 2027");
/** Everything a command could change: the commits, the tags, the files and what is staged. */
const state = () => [git("rev-parse", "HEAD"), git("tag"), git("status", "--porcelain"), readFileSync(join(folder, "docs/changes.md"), "utf8"), readdirSync(join(folder, "docs/next-release")).join()].join("\n");

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "patria-record-"));
  git("init", "--quiet");
  git("config", "user.name", "test");
  git("config", "user.email", "test@localhost");
  git("config", "core.hooksPath", "hooks");
  git("config", "core.autocrlf", "false");
  for (const path of ["docs/next-release", "hooks"]) mkdirSync(join(folder, path), { recursive: true });
  write("docs/changes.md", "# Changes\n\nNo version has been made yet.\n");
  write("docs/next-release/README.md", "# Notes\n");
  change("one");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

test.each(["patch", "minor", "major"])("before the first version, %s plans 0.1.0 from the commit, with its notes", (word) => {
  expect(plan(word)).toEqual({ version: "0.1.0", first: true, commit: git("rev-parse", "--short", "HEAD"), notes: [{ file: "one.md", text: "# one. A change\n\n- **New:** one.\n" }] });
});

test("a version ends with a commit and a tag, and its notes in the list", () => {
  expect(cut("patch")).toEqual([]);
  expect(git("log", "-1", "--format=%s")).toBe("Version 0.1.0");
  expect(git("tag")).toBe("v0.1.0");
  expect(git("status", "--porcelain")).toBe("");
  expect(readFileSync(join(folder, "docs/changes.md"), "utf8")).toBe("# Changes\n\n## 0.1.0, 1 January 2027\n\n### one. A change\n\n- **New:** one.\n");
  expect(readdirSync(join(folder, "docs/next-release"))).toEqual(["README.md"]);
});

test("the commit of a version changes only docs, so the image of the commit before it is the image of the tag", () => {
  const built = git("rev-parse", "HEAD");
  cut("patch");
  expect(git("rev-parse", "v0.1.0^{commit}")).not.toBe(built);
  expect(git("rev-parse", "v0.1.0~1")).toBe(built);
  expect(git("diff", "--name-only", built, "v0.1.0").split("\n").sort()).toEqual(["docs/changes.md", "docs/next-release/one.md"]);
});

test("the next ones count up from the newest tag", () => {
  cut("patch");
  change("two");
  expect(plan("patch").version).toBe("0.1.1");
  expect(plan("minor").version).toBe("0.2.0");
  expect(plan("major")).toMatchObject({ version: "1.0.0", first: false, notes: [{ file: "two.md" }] });
  expect(cut("0.9.0")).toEqual([]);
  change("three");
  expect(cut("minor")).toEqual([]);
  expect(git("tag", "--sort=version:refname").split("\n")).toEqual(["v0.1.0", "v0.9.0", "v0.10.0"]);
  expect(readFileSync(join(folder, "docs/changes.md"), "utf8").match(/^## .*/gm)).toEqual(["## 0.10.0, 1 January 2027", "## 0.9.0, 1 January 2027", "## 0.1.0, 1 January 2027"]);
});

test("refuses a number that isn't newer, changes that aren't committed, and a version without notes", () => {
  cut("0.3.0");
  // Nothing new since 0.3.0.
  expect(planVersion(folder, "patch")).toEqual({ problem: expect.stringContaining("There are no notes in docs/next-release/") });
  change("two");
  expect(planVersion(folder, "0.3.0")).toEqual({ problem: expect.stringContaining("Version 0.3.0 is made already") });
  expect(planVersion(folder, "0.2.9")).toEqual({ problem: expect.stringContaining("0.3.0 is the newest version") });
  expect(planVersion(folder, "next")).toEqual({ problem: expect.stringContaining("bun run cut patch") });
  write("two.txt", "changed\n");
  expect(planVersion(folder, "patch")).toEqual({ problem: expect.stringContaining("changes that aren't committed") });
  git("checkout", "--", "two.txt");
  write("new.txt", "not in Git yet\n");
  expect(planVersion(folder, "patch")).toEqual({ problem: expect.stringContaining("changes that aren't committed") });
  rmSync(join(folder, "new.txt"));
  expect(plan("patch").version).toBe("0.3.1");
});

// The real command, on this small project.
const command = (...args: string[]) => spawnSync("bun", [join(import.meta.dirname, "../cut.ts"), ...args], { cwd: folder, env: { ...process.env, PATRIA_CUT_FOLDER: folder }, encoding: "utf8" });

test("a dry run says the number, the commit and the notes, and changes nothing", () => {
  change("two");
  const before = state();
  const first = command("minor", "--dry-run");
  expect(first.stdout).toContain("There is no version yet, so this is the first one.");
  expect(first.stdout).toContain(`Version 0.1.0, from commit ${git("rev-parse", "--short", "HEAD")}, with 2 notes.`);
  expect(first.stdout).toContain("one.md: one. A change");
  expect(first.stdout).toContain("two.md: two. A change");
  expect(first.stdout).toContain("Nothing was changed.");
  expect(first.status).toBe(0);
  expect(state()).toBe(before);

  cut("patch");
  change("three");
  const after = state();
  const next = command("--dry-run", "major");
  expect(next.stdout).toContain("Version 1.0.0, from commit");
  expect(next.stdout).toContain("with 1 note.");
  expect(next.stdout).not.toContain("the first one");
  expect(next.status).toBe(0);
  expect(state()).toBe(after);
}, 30_000);

test("the command refuses with the reason, also in a dry run, and changes nothing", () => {
  cut("patch");
  change("two");
  write("two.txt", "changed\n");
  const before = state();
  for (const [args, reason] of [
    [["patch"], "changes that aren't committed"],
    [["patch", "--dry-run"], "changes that aren't committed"],
    [["0.1.0", "--dry-run"], "Version 0.1.0 is made already"],
    [["0.0.9"], "0.1.0 is the newest version"],
    [[], "Say which version to make"],
    [["patch", "minor"], "Say one version"],
    [["--yes"], "Say one version"],
  ] as const) {
    const result = command(...args);
    expect(result.stderr).toContain("Stopped. ");
    expect(result.stderr).toContain(reason);
    expect(result.status).toBe(1);
  }
  expect(state()).toBe(before);
}, 60_000);

test("with a copy elsewhere, it says to push with the tags, and that push takes them along", () => {
  cut("patch");
  expect(pushReminder(folder)).toBeUndefined();
  const elsewhere = join(folder, "elsewhere.git");
  git("init", "--quiet", "--bare", elsewhere);
  git("remote", "add", "origin", elsewhere);
  expect(pushReminder(folder)).toContain("git push --follow-tags");
  // --follow-tags only takes annotated tags, which a version gets.
  git("push", "--quiet", "--follow-tags", "origin", "HEAD:main");
  expect(git("--git-dir", elsewhere, "tag")).toBe("v0.1.0");
});

test("when Git refuses the commit, it names the tag as still to do too", () => {
  const planned = plan("0.2.0");
  writeFileSync(join(folder, "hooks/pre-commit"), "#!/bin/sh\nexit 1\n");
  chmodSync(join(folder, "hooks/pre-commit"), 0o755);
  const left = recordVersion(folder, planned, "1 January 2027");
  expect(left).toHaveLength(2);
  expect(left[0]).toMatch(/^git commit .*"Version 0\.2\.0"/);
  expect(left[1]).toBe('git tag --annotate v0.2.0 --message "Version 0.2.0"');
  expect(git("tag")).toBe("");
});

test("a version made elsewhere is known once its tags are asked for, and the files stay as they are", () => {
  change("first");
  const elsewhere = mkdtempSync(join(tmpdir(), "patria-elsewhere-"));
  spawnSync("git", ["clone", "--quiet", "--bare", folder, elsewhere]);
  // Made there, as the Release button does: this folder doesn't have the commit or the tag.
  const other = mkdtempSync(join(tmpdir(), "patria-other-"));
  spawnSync("git", ["clone", "--quiet", elsewhere, other]);
  for (const args of [["config", "user.name", "test"], ["config", "user.email", "test@localhost"], ["commit", "--quiet", "--allow-empty", "--message", "Version 0.1.0"], ["tag", "--annotate", "v0.1.0", "--message", "Version 0.1.0"], ["push", "--quiet", "--follow-tags"]])
    spawnSync("git", args, { cwd: other });

  fetchTags(folder);
  expect(tagsOf(folder)).toEqual([]);
  git("remote", "add", "origin", elsewhere);
  const before = git("rev-parse", "HEAD");
  fetchTags(folder);
  expect(tagsOf(folder)).toEqual(["v0.1.0"]);
  expect(git("rev-parse", "HEAD")).toBe(before);
  expect(git("status", "--porcelain")).toBe("");

  // A copy that can't be reached leaves what this PC knows.
  git("remote", "set-url", "origin", join(elsewhere, "gone"));
  fetchTags(folder);
  expect(tagsOf(folder)).toEqual(["v0.1.0"]);
  for (const made of [elsewhere, other]) rmSync(made, { recursive: true, force: true });
});
