/**
 * The automatic checks: `bun run check`. Git runs them before every commit.
 * With `--message <file>` it checks the note of the commit being made.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { agentsProblems, linkProblems } from "./lib/docs";
import { migrationProblems, type Migrations } from "./lib/migrations";
import { noteProblem, parseLog } from "./lib/notes";
import { parseProgress } from "./lib/progress";
import { kitProblems, siteProblems } from "./lib/styling";

process.chdir(join(import.meta.dir, ".."));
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

/** The last release, or undefined when nothing was released yet. */
const lastRelease = () => run("git", "describe", "--tags", "--match", "v*", "--abbrev=0").out.trim() || undefined;

function notes() {
  const since = lastRelease();
  const log = git("log", "--no-merges", "--name-status", "--format=%x01%h%x02%B%x03", ...(since ? [`${since}..HEAD`] : []));
  return parseLog(log).flatMap(({ id, message, files }) => {
    const problem = noteProblem(message, files);
    return problem ? [`commit ${id} "${message.split("\n")[0]}" ${problem}`] : [];
  });
}

function styling() {
  const read = (path: string) => readFileSync(path, "utf8");
  return [
    ...filesIn("packages/web").flatMap((path) => siteProblems(path, /\.[cm]?[jt]sx?$/.test(path) ? read(path) : "")),
    ...filesIn("packages/platform-kit/src").flatMap((path) => kitProblems(path, /\.[cm]?[jt]sx?$/.test(path) ? read(path) : "")),
  ];
}

function migrations() {
  if (!existsSync(migrationsDir)) return [];
  const load = (read: (path: string) => string, files: string[]): Migrations => ({
    entries: JSON.parse(read(`${migrationsDir}/meta/_journal.json`)).entries,
    sql: Object.fromEntries(files.filter((f) => /^[^/]+\.sql$/.test(f)).map((f) => [f.slice(0, -4), read(`${migrationsDir}/${f}`)])),
  });
  const now = load((path) => readFileSync(path, "utf8"), readdirSync(migrationsDir));
  const release = lastRelease();
  const old = release ? git("ls-tree", "--name-only", release, `${migrationsDir}/`).trim() : "";
  if (!old) return migrationProblems(now);
  return migrationProblems(now, load((path) => git("show", `${release}:${path}`), old.split("\n").map((path) => path.slice(migrationsDir.length + 1))));
}

function types() {
  return ["scripts", "packages/platform-kit", "packages/web"]
    .filter((folder) => existsSync(join(folder, "tsconfig.json")))
    .flatMap((folder) => {
      const result = run("bun", "x", "tsc", "--noEmit", "-p", folder);
      return result.ok ? [] : result.all.trim().split("\n");
    });
}

const checks: Record<string, () => string[]> = {
  "Every change has its note": notes,
  "All styling comes from the kit": styling,
  "Migrations are in order and only add": migrations,
  "The progress list has its proof and next steps": () => parseProgress(readFileSync("docs/progress.md", "utf8")).problems.map((p) => `docs/progress.md ${p}`),
  "The docs are in shape": () => [
    ...agentsProblems(readFileSync("AGENTS.md", "utf8")),
    ...linkProblems(["AGENTS.md", "CLAUDE.md", ...filesIn("docs").filter((path) => path.endsWith(".md"))]),
  ],
  "Types fit": types,
};

const messageFile = process.argv[2] === "--message" ? process.argv[3] : undefined;
if (messageFile) {
  // Git writes MERGE_HEAD while it makes a merge. The commits inside it have their own notes.
  const merging = existsSync(git("rev-parse", "--git-path", "MERGE_HEAD").trim());
  const files = git("diff", "--cached", "--name-only", "--diff-filter=d").trim().split("\n");
  const problem = merging ? undefined : noteProblem(readFileSync(messageFile, "utf8"), files);
  if (problem) {
    console.error(`This commit ${problem}.`);
    process.exit(1);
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
    console.error(`\n${failed} of ${Object.keys(checks).length} checks failed.`);
    process.exit(1);
  }
}
