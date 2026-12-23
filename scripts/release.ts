/**
 * `bun run release 0.2.0`: tests this version, builds it, and puts it online with deploy/release.sh.
 * `bun run release back`: starts the previous version again.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addRelease, isNewer } from "./lib/changes";
import { ensureSettings, linux, root, serverStack } from "./lib/stack";

const notesDir = join(root, "docs/next-release");
const wanted = process.argv[2] ?? "";

function run(command: string, ...args: string[]) {
  const { status, error } = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (error) throw error;
  if (status !== 0) stop(`"${[command, ...args].join(" ")}" failed. Nothing was released.`);
}
function git(...args: string[]) {
  const { status, stdout, stderr } = spawnSync("git", args, { cwd: root, maxBuffer: 1e9 });
  if (status !== 0) stop(`git ${args.join(" ")} failed: ${stderr}`);
  return stdout;
}
function stop(message: string): never {
  console.error(`\nStopped. ${message}`);
  process.exit(1);
}

if (wanted === "back") {
  process.exit(linux(["./release.sh", "back"], { mayFail: true }).status ?? 1);
}
if (!/^\d+\.\d+\.\d+$/.test(wanted)) stop('Say which version: bun run release 0.2.0, or: bun run release back');

const last = String(git("tag", "--list", "v*", "--sort=-version:refname")).split("\n")[0]!.slice(1);
if (last && !isNewer(wanted, last)) stop(`${last} is already released. Pick a higher number than that.`);
if (String(git("status", "--porcelain")).trim()) stop("There are changes that aren't committed. A release is made from a commit, so commit them first.");
const notes = readdirSync(notesDir).filter((file) => file.endsWith(".md") && file !== "README.md").sort();
if (!notes.length) stop("There are no notes in docs/next-release/, so there is nothing new to release.");
const commit = String(git("rev-parse", "--short", "HEAD")).trim();

console.log(`Version ${wanted}, from commit ${commit}, with ${notes.length} notes.\n`);
run("bun", "run", "check");
run("bun", "run", "test");
run("bun", "run", "test:migrations");

console.log("\nBuilding the image from the commit...");
linux(["docker", "build", "--quiet", "--file", "deploy/Dockerfile", "--build-arg", `APP_VERSION=${wanted}`, "--label", `commit=${commit}`, "--tag", `patria-learn:${wanted}`, "-"], {
  input: git("archive", "--format=tar", "HEAD"),
  stdio: ["pipe", "inherit", "inherit"],
});
run("bun", "run", "test:site", wanted);

ensureSettings(serverStack);
if (linux(["./release.sh", wanted], { mayFail: true }).status !== 0) process.exit(1);

// Only now is it really released, so only now does the list say so.
const changes = join(root, "docs/changes.md");
const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date());
writeFileSync(changes, addRelease(readFileSync(changes, "utf8"), wanted, date, notes.map((file) => ({ file, text: readFileSync(join(notesDir, file), "utf8") }))));
for (const file of notes) rmSync(join(notesDir, file));
const record = () => {
  for (const args of [
    ["add", "docs/changes.md", "docs/next-release"],
    ["commit", "--quiet", "--message", `Release ${wanted}`, "--message", "no note: the notes of this release moved to docs/changes.md"],
    ["tag", "--annotate", `v${wanted}`, "--message", `Release ${wanted}`],
  ]) {
    if (spawnSync("git", args, { cwd: root, stdio: "inherit" }).status !== 0) {
      stop(`Version ${wanted} is online, but Git didn't record it. Fix the problem above, then run: git ${args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(" ")}`);
    }
  }
};
record();
console.log(`\nReleased ${wanted}. The site is at http://${serverStack.address}`);
