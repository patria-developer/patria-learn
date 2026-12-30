/**
 * The automatic checks: `bun run check`. The hooks in .githooks/ run it like this:
 * `--before-commit`: instead of the notes of past commits, checks that what was checked is what gets committed.
 * `--message <file>`: checks the note of the commit being made.
 * `--prepared <file>`: the same for a revert, which Git commits without the other hooks.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { agentsProblems, linkProblems } from "./lib/docs";
import { fileSizeProblems, type StagedFile } from "./lib/file-size";
import { migrationProblems, type Migrations } from "./lib/migrations";
import { historyProblems, noteProblem, parseLog } from "./lib/notes";
import { parseProgress } from "./lib/progress";
import { kitProblems, siteProblems } from "./lib/styling";

// The tests point this at a small project of their own.
process.chdir(process.env.PATRIA_CHECK_FOLDER ?? join(import.meta.dir, ".."));
const tsc = join(import.meta.dir, "../node_modules/typescript/bin/tsc");
const migrationsDir = "packages/web/drizzle";

function run(command: string, ...args: string[]) {
  const { status, stdout, stderr, error } = spawnSync(command, args, { encoding: "utf8", maxBuffer: 1e9 });
  if (error) throw error;
  return { ok: status === 0, out: stdout, all: stdout + stderr };
}
function git(...args: string[]) {
  const result = run("git", "-c", "core.quotePath=false", ...args);
  if (!result.ok) throw new Error(`git ${args[0]} failed: ${result.all.trim()}`);
  return result.out;
}

function filesIn(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(relative(".", entry.parentPath), entry.name).replaceAll("\\", "/"))
    .filter((path) => !/(^|\/)(node_modules|\.next|dist)\//.test(path));
}

/** The tag of the last version, or undefined when there is none yet. */
const lastVersion = () => run("git", "describe", "--tags", "--match", "v*", "--abbrev=0").out.trim() || undefined;

function notes() {
  const since = lastVersion();
  const range = since ? [`${since}..HEAD`] : [];
  const commits = parseLog(git("log", "--no-merges", "--name-status", "--format=%x01%H%x02%B%x03", ...range));
  return historyProblems(commits, git("log", "--format=%B", ...range));
}

/** The checks look at the folder. So it must hold what is about to be committed. */
function staged() {
  // Each entry is "XY path": X is what is staged, Y is what changed after that.
  const entries = git("status", "--porcelain", "-z", "--no-renames", "--untracked-files=all").split("\0").filter(Boolean);
  // Docs that somebody else is still writing may stay behind: the code doesn't depend on them.
  const left = entries.filter((e) => e[0] !== "?" && e[1] !== " " && (e[0] !== " " || !e.startsWith("docs/", 3))).map((e) => e.slice(3));
  const untracked = entries.filter((e) => /^\?\? (packages|scripts|e2e|deploy)\//.test(e)).map((e) => e.slice(3));
  return [
    ...left.map((path) => `${path} has changes that aren't staged. Stage them too (git add), or set them aside`),
    ...untracked.map((path) => `${path} isn't in Git yet. Add it (git add), ignore it in .gitignore, or move it away`),
  ];
}

function stagedFileSizes(): string[] {
  const parts = git("diff", "--cached", "--raw", "--no-renames", "--diff-filter=ACMR", "-z").split("\0");
  const entries: { path: string; sha: string }[] = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const meta = parts[i];
    const path = parts[i + 1];
    if (!meta || !path) continue;
    const [, newMode, , newSha] = meta.split(" ");
    if ((newMode === "100644" || newMode === "100755") && newSha) entries.push({ path, sha: newSha });
  }
  if (!entries.length) return [];
  // Measure staged blobs directly so unstaged edits or working-tree stats never skew the result.
  const sizes = spawnSync("git", ["cat-file", "--batch-check=%(objectsize)"], {
    input: entries.map((entry) => entry.sha).join("\n") + "\n",
    encoding: "utf8",
    maxBuffer: 1e9,
  });
  if (sizes.error) throw sizes.error;
  if (sizes.status !== 0) throw new Error(`git cat-file failed: ${(sizes.stdout + sizes.stderr).trim()}`);
  const lines = sizes.stdout.trim().split("\n");
  const files: StagedFile[] = entries.map((entry, index) => ({
    path: entry.path,
    bytes: Number(lines[index]?.trim()),
  }));
  return fileSizeProblems(files);
}

function styling() {
  const read = (path: string) => readFileSync(path, "utf8");
  return [
    ...filesIn("packages/web").flatMap((path) => siteProblems(path, /\.[cm]?[jt]sx?$/.test(path) ? read(path) : "")),
    ...filesIn("packages/platform-kit/src").flatMap((path) => kitProblems(path, /\.([cm]?[jt]sx?|p?css)$/.test(path) ? read(path) : "")),
  ];
}

function migrations() {
  if (!existsSync(migrationsDir)) return [];
  const load = (read: (path: string) => string, files: string[]): Migrations => ({
    entries: JSON.parse(read(`${migrationsDir}/meta/_journal.json`)).entries,
    sql: Object.fromEntries(files.filter((f) => /^[^/]+\.sql$/.test(f)).map((f) => [f.slice(0, -4), read(`${migrationsDir}/${f}`)])),
  });
  const now = load((path) => readFileSync(path, "utf8"), readdirSync(migrationsDir));
  const version = lastVersion();
  const old = version ? git("ls-tree", "--name-only", version, `${migrationsDir}/`).trim() : "";
  if (!old) return migrationProblems(now);
  return migrationProblems(now, load((path) => git("show", `${version}:${path}`), old.split("\n").map((path) => path.slice(migrationsDir.length + 1))));
}

function types() {
  return ["scripts", "packages/platform-kit", "packages/web"]
    .filter((folder) => existsSync(join(folder, "tsconfig.json")))
    .flatMap((folder) => {
      const result = run("bun", tsc, "--noEmit", "-p", folder);
      return result.ok ? [] : result.all.trim().split("\n");
    });
}

const beforeCommit = process.argv[2] === "--before-commit";
const checks: Record<string, () => string[]> = {
  // Before a commit, past commits don't count: one without a note must not block all later ones.
  ...(beforeCommit
    ? {
        "What was checked is what gets committed": staged,
        "Staged files are under 5,000 tokens": stagedFileSizes,
      }
    : { "Every change has its note": notes }),
  "All styling comes from the kit": styling,
  "Migrations are in order and only add": migrations,
  "The progress list has its proof and next steps": () => parseProgress(readFileSync("docs/progress.md", "utf8")).problems.map((p) => `docs/progress.md ${p}`),
  "The docs are in shape": () => [
    ...agentsProblems(readFileSync("AGENTS.md", "utf8")),
    ...linkProblems(["AGENTS.md", "CLAUDE.md", ...filesIn("docs").filter((path) => path.endsWith(".md"))]),
  ],
  "Types fit": types,
};

/**
 * Git doesn't say that a commit is an amend, but an amend keeps the author date of HEAD.
 * A new commit made in the same second as HEAD has that date too. Then HEAD was also
 * committed in that second, so such a HEAD is never taken as being amended.
 * Returns what the amended commit is compared with: its parents.
 */
function amended(): string[] | undefined {
  const head = run("git", "log", "-1", "--format=%at %ct %P");
  if (!head.ok) return; // The first commit.
  const [written, committed, ...parents] = head.out.trim().split(" ");
  if (written !== committed && process.env.GIT_AUTHOR_DATE?.split(" ")[0] === `@${written}`) return parents.filter(Boolean);
}

/** What is wrong with the note of the commit being made. */
function commitProblem(message: string) {
  const parents = amended();
  // A merge needs no note: the commits inside it have their own. Git writes MERGE_HEAD while it makes one.
  if ((parents?.length ?? 0) > 1 || existsSync(git("rev-parse", "--git-path", "MERGE_HEAD").trim())) return;
  // The first commit has no parent, so it is compared with Git's empty folder.
  const base = parents ? [parents[0] ?? "4b825dc642cb6eb9a060e54bf8d69288fbee4904"] : [];
  const files = git("diff", "--cached", "--name-only", "--diff-filter=d", ...base).trim().split("\n");
  return noteProblem(message, files);
}

function refuse(problem: string): never {
  console.error(problem);
  process.exit(1);
}

const messageFile = process.argv[3] ?? "";
if (process.argv[2] === "--message") {
  const problem = commitProblem(readFileSync(messageFile, "utf8"));
  if (problem) refuse(`This commit ${problem}.`);
} else if (process.argv[2] === "--prepared") {
  const message = readFileSync(messageFile, "utf8");
  // `git revert` runs only this hook. GIT_EDITOR is ":" when no editor opens; otherwise commit-msg
  // still follows, except when `git revert` itself opens one. A cherry-pick repeats an old commit.
  const last = process.env.GIT_EDITOR === ":" || process.env.GIT_REFLOG_ACTION?.startsWith("revert");
  const picking = run("git", "rev-parse", "--quiet", "--verify", "CHERRY_PICK_HEAD").ok;
  if (/^(Revert|Reapply) "/.test(message) && last && !picking && commitProblem(message)) {
    refuse(
      'This revert has no note and doesn\'t say why. The change is already taken back and staged. Commit it yourself and say why: git commit -m "Take back <what>" -m "no note: <why it is taken back>"',
    );
  }
} else {
  let failed = 0;
  for (const [name, check] of Object.entries(checks)) {
    const problems = check();
    console.log(`${problems.length ? "✗" : "✓"} ${name}`);
    for (const problem of problems) console.log(`    ${problem}`);
    if (problems.length) failed++;
  }
  if (failed) {
    console.error(`\n${failed} of ${Object.keys(checks).length} checks failed. Fix what is listed above.`);
    process.exit(1);
  }
}
