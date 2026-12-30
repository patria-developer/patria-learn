/**
 * The real hooks and the real check.ts, on a small throwaway project.
 * Its `test` script is a stub, so a commit made here can't start these tests again.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const project = join(import.meta.dirname, "..");
const top = mkdtempSync(join(tmpdir(), "patria-checks-"));
const repo = join(top, "repo");

// Hooks set GIT_DIR, GIT_INDEX_FILE and more. Left in, they would point these commands at the real project.
const env: Record<string, string | undefined> = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
Object.assign(env, { GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(top, "gitconfig") });

function run(command: string, args: string[], extra: Record<string, string> = {}) {
  const { status, stdout, stderr, error } = spawnSync(command, args, { cwd: repo, env: { ...env, ...extra }, encoding: "utf8" });
  if (error) throw error;
  return { status, out: stdout + stderr };
}
function git(...args: string[]) {
  const result = run("git", args);
  if (result.status !== 0) throw new Error(`git ${args.join(" ")}: ${result.out}`);
  return result.out.trim();
}
const head = () => git("rev-parse", "HEAD");
const check = () => run("bun", ["run", "check"]);

function write(files: Record<string, string>) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
}
function stage(files: Record<string, string>) {
  write(files);
  git("add", "--", ...Object.keys(files));
}
const commit = (message: string, ...args: string[]) => run("git", ["commit", "-q", "-m", message, ...args]);

/** A change with its own note. */
const change = (name: string) => ({ [`packages/web/${name}.ts`]: "export {};\n", [`docs/next-release/${name}.md`]: `# ${name}\n` });
function accepted(result: { status: number | null; out: string }) {
  expect(result.out).not.toContain("✗");
  expect(result.status, result.out).toBe(0);
}
function refused(action: () => { status: number | null; out: string }, words: string) {
  const before = head();
  const result = action();
  expect(result.out).toContain(words);
  expect(result.status).not.toBe(0);
  expect(head()).toBe(before);
}

beforeAll(() => {
  mkdirSync(repo);
  writeFileSync(join(top, "gitconfig"), "[user]\nname = t\nemail = t@example.com\n[core]\nautocrlf = false\n");
  write({
    "package.json": JSON.stringify({ scripts: { check: "bun scripts/check.ts", test: "bun scripts/fake-test.ts" } }),
    "scripts/check.ts": `process.env.PATRIA_CHECK_FOLDER = import.meta.dir + "/..";\nconst real: string = ${JSON.stringify(pathToFileURL(join(project, "scripts/check.ts")).href)};\nawait import(real);\n`,
    "scripts/fake-test.ts": `import { existsSync } from "node:fs";\nif (existsSync("fail-test")) {\n  console.log("a test failed");\n  process.exit(1);\n}\n`,
    "AGENTS.md": "# Rules\n",
    "CLAUDE.md": "See AGENTS.md\n",
    "docs/progress.md": "## M0. Start\n\n- [ ] **F1** Docs\n",
    "docs/next-release/README.md": "# Next release\n",
    "packages/web/drizzle/meta/_journal.json": JSON.stringify({ entries: [{ tag: "0000_start", when: 1 }] }),
    "packages/web/drizzle/0000_start.sql": "CREATE TABLE a (id int);\n",
  });
  mkdirSync(join(repo, ".githooks"));
  for (const hook of readdirSync(join(project, ".githooks"))) {
    copyFileSync(join(project, ".githooks", hook), join(repo, ".githooks", hook));
    chmodSync(join(repo, ".githooks", hook), 0o755);
  }
  git("init", "-q", "-b", "main");
  git("add", "-A");
  // This one has no note. It is part of the release, so it must never be reported.
  git("commit", "-q", "-m", "Start");
  git("tag", "--annotate", "v0.1.0", "-m", "Release 0.1.0");
  git("config", "core.hooksPath", ".githooks");
});
afterAll(() => rmSync(top, { recursive: true, force: true, maxRetries: 5 }));
beforeEach(() => {
  // Also ends a merge or a revert that a test left half done.
  git("reset", "-q", "--hard");
  git("checkout", "-q", "main");
  git("clean", "-q", "-fd");
});

test("takes a change with a note, and one that says why it has none", () => {
  stage(change("one"));
  accepted(commit("One"));
  stage({ "docs/product.md": "# Product\n" });
  accepted(commit("Words\n\nno note: only words"));
  accepted(check());
});

// One commit with everything wrong: each check has to say its own part.
test("refuses what each check refuses", () => {
  stage({
    "docs/next-release/bad.md": "# Bad\n",
    "packages/web/a.css": "a {}\n",
    "packages/platform-kit/src/a.ts": 'fetch("/a");\n',
    "packages/platform-kit/src/a.css": "@media (prefers-color-scheme: dark) {\n  a {\n    color: inherit;\n  }\n}\n",
    "packages/web/drizzle/0000_start.sql": "CREATE TABLE b (id int);\n",
    "docs/progress.md": "## M0. Start\n\n- [x] **F1** Docs\n",
    "docs/a.md": "[b](b.md)\n",
    "AGENTS.md": "line\n".repeat(150),
    // Only here: the type check is slow, and the other commits don't need it.
    "scripts/tsconfig.json": JSON.stringify({ compilerOptions: { noEmit: true, types: [], lib: ["es2022"] }, files: ["typed.ts"] }),
    "scripts/typed.ts": 'export const one: number = "1";\n',
  });
  const before = head();
  const result = commit("Bad");
  for (const words of ["a.css is a style sheet", "calls fetch", "packages/platform-kit/src/a.css", "is in a version", 'no "Proof:" line', "doesn't exist", "has 150 lines", "TS2322"]) {
    expect(result.out).toContain(words);
  }
  expect(result.status).not.toBe(0);
  expect(head()).toBe(before);
});

test("refuses a change without a note, and one whose tests fail", () => {
  stage({ "packages/web/b.ts": "export {};\n" });
  refused(() => commit("No note"), "This commit has no note");
  stage(change("two"));
  write({ "fail-test": "" });
  refused(() => commit("Tests fail"), "a test failed");
});

test("refuses what isn't staged the way it was checked", () => {
  stage(change("three"));
  write({ "packages/web/three.ts": "export const later = 1;\n" });
  refused(() => commit("Half"), "packages/web/three.ts has changes that aren't staged");
  git("add", "packages/web/three.ts");
  write({ "AGENTS.md": "# Other rules\n" });
  refused(() => commit("Forgot an edit"), "AGENTS.md has changes that aren't staged");
  git("restore", "AGENTS.md");
  write({ "scripts/new.ts": "export {};\n" });
  refused(() => commit("Forgot a file"), "scripts/new.ts isn't in Git yet");
  rmSync(join(repo, "scripts/new.ts"));
  // Someone else's work elsewhere doesn't get in the way.
  write({ "docs/product.md": "# Changed\n", "docs/other.md": "# Other\n" });
  accepted(commit("Three"));
});

// Setting up needs no hooks, and running them is slow. The past author date is what slow hooks give.
const past = { GIT_AUTHOR_DATE: "@1700000000 +0000" };
const unchecked = (message: string, extra: Record<string, string> = past) =>
  run("git", ["-c", "core.hooksPath=none", "commit", "-q", "-m", message], extra);
/** A commit with its note. */
function noted(name: string, extra?: Record<string, string>) {
  stage(change(name));
  accepted(unchecked(name, extra));
}

test("an amend is compared with the commit before", () => {
  noted("four");
  accepted(run("git", ["commit", "-q", "--amend", "--no-edit"]));
  accepted(commit("Four, said better", "--amend"));
  git("rm", "-q", "docs/next-release/four.md");
  refused(() => commit("Four without its note", "--amend"), "has no note");
});

test("a new commit in the same second as HEAD is not an amend", () => {
  const second = { GIT_AUTHOR_DATE: "@1700000001 +0000" };
  noted("five", { ...second, GIT_COMMITTER_DATE: "@1700000001 +0000" });
  stage({ "packages/web/c.ts": "export {};\n" });
  refused(() => run("git", ["commit", "-q", "-m", "No note"], second), "has no note");
});

test("a merge without conflicts is checked, and needs no note", () => {
  git("checkout", "-q", "-b", "side");
  // No note comes in with this branch, so the merge can't pass by bringing one along.
  stage({ "docs/side.md": "side\n" });
  accepted(unchecked("Side\n\nno note: for the test"));
  git("checkout", "-q", "main");
  noted("seven");
  write({ "fail-test": "" });
  refused(() => run("git", ["merge", "--no-edit", "side"]), "a test failed");
  run("git", ["merge", "--abort"]);
  rmSync(join(repo, "fail-test"));
  accepted(run("git", ["merge", "--no-edit", "side"]));
  // With conflicts it is `git commit` that finishes the merge.
  git("checkout", "-q", "-b", "clash", "HEAD~1");
  stage({ "packages/web/seven.ts": "export const other = 1;\n" });
  accepted(unchecked("Clash"));
  git("checkout", "-q", "main");
  stage({ "packages/web/seven.ts": "export const mine = 1;\n" });
  accepted(unchecked("Mine"));
  run("git", ["merge", "--no-edit", "clash"]);
  stage({ "packages/web/seven.ts": "export const both = 1;\n" });
  accepted(run("git", ["commit", "-q", "-m", "Merge clash"], past));
  expect(git("log", "-1", "--format=%P").split(" ")).toHaveLength(2);
  accepted(run("git", ["commit", "-q", "--amend", "--no-edit"]));
});

test.each([["--no-edit"], ["--edit"]])("refuses `git revert %s` without a reason", (flag) => {
  noted(`eight${flag}`);
  refused(() => run("git", ["revert", flag, "HEAD"], { GIT_EDITOR: "true" }), "This revert has no note");
  accepted(commit("Take back eight", "-m", "no note: it broke the page"));
});

test("takes a revert that says why or brings a note back, and a cherry-pick of one", () => {
  noted("nine");
  git("revert", "-n", "HEAD");
  accepted(commit('Revert "nine"\n\nno note: it broke the page'));
  // Reverting the revert brings the note back.
  accepted(run("git", ["revert", "--no-edit", "HEAD"]));
  git("checkout", "-q", "-b", "picked");
  stage({ "docs/x.md": "x\n" });
  // Made without hooks, as before they were turned on.
  accepted(unchecked('Revert "old"'));
  const old = head();
  git("reset", "-q", "--hard", "HEAD~1");
  accepted(run("git", ["cherry-pick", old]));
});

test("a commit without a note blocks `bun run check`, not later commits, until one makes up for it", () => {
  git("reset", "-q", "--hard", "v0.1.0");
  stage({ "packages/web/d.ts": "export {};\n" });
  accepted(unchecked("Slipped in"));
  const id = head().slice(0, 7);
  const failed = check();
  expect(failed.out).toContain(`commit ${id} "Slipped in" has no note`);
  expect(failed.out).toContain(`no note for ${id}:`);
  expect(failed.status).toBe(1);
  noted("ten");
  accepted(run("git", ["commit", "-q", "--allow-empty", "-m", "Repair", "-m", "no note: only a repair", "-m", `no note for ${id}: made before the hooks`]));
  accepted(check());
});

test("refuses staged authored files over 5,000 tokens and ignores non-authored or unstaged ones", () => {
  stage({ "packages/web/big.ts": "a".repeat(20_001), "docs/next-release/big.md": "# Big\n" });
  refused(() => commit("Too big"), "How to split oversized files");
  git("rm", "-qf", "packages/web/big.ts", "docs/next-release/big.md");

  stage({ "packages/web/exact.ts": "a".repeat(20_000), "docs/next-release/exact.md": "# Exact\n" });
  accepted(commit("Exact limit"));

  stage({
    "bun.lock": "x".repeat(25_000),
    "packages/web/drizzle/meta/0001_snapshot.json": "{}".repeat(15_000),
  });
  accepted(commit("Ignored files\n\nno note: generated files"));

  stage({ "packages/web/legacy.ts": "a".repeat(25_000) });
  accepted(unchecked("Legacy\n\nno note: existed before hook"));
  stage({ "packages/web/small.ts": "export {};\n", "docs/next-release/small.md": "# Small\n" });
  accepted(commit("Small alongside legacy"));

  git("rm", "-q", "packages/web/legacy.ts");
  accepted(commit("Delete legacy\n\nno note: remove old file"));
});
