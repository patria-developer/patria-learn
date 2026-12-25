/**
 * `bun run release 0.2.0`: tests this version, builds it, and puts it online with deploy/server/release.sh.
 * `bun run release back`: starts the previous version again.
 *
 * With deploy/online.env it goes to the server named there, over SSH: the tested image and the setup files are
 * copied, and release.sh runs there. Without that file, everything stays on this PC.
 * A released version can be sent to the server again, such as after a changed setting or to a new one: it goes
 * out as it was tagged.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { addRelease, isNewer } from "./lib/changes";
import { checkOnline, releasedAgain } from "./lib/online";
import { pushReminder, recordRelease } from "./lib/record";
import { checkPublic, exampleSettings, online, reach, releaseThere, sendFiles, sendImage } from "./lib/server";
import { ensureSettings, linux, root, serverStack } from "./lib/stack";

const notesDir = join(root, "docs/next-release");
const args = process.argv.slice(2);
const yes = args.includes("--yes");
const [wanted = ""] = args.filter((arg) => arg !== "--yes");
const target = online();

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

/** A release online is asked for twice. */
async function confirm() {
  if (yes) return;
  if (!process.stdin.isTTY) stop("Nobody can be asked here. Add --yes to go online.");
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  const typed = (await lines.question(`Type ${wanted} once more to go online: `)).trim();
  lines.close();
  if (typed !== wanted) stop("Not the same. Nothing was changed.");
}

if (wanted !== "back" && !/^\d+\.\d+\.\d+$/.test(wanted)) stop('Say which version: bun run release 0.2.0, or: bun run release back');

// Before anything happens, say where it goes.
if (target) {
  console.log(`This goes ONLINE: ${target.site || "(no SITE_ADDRESS)"}, on the server ${target.server || "(no SERVER)"}, because deploy/online.env is there.\n`);
  const { blocking } = checkOnline(target.text, exampleSettings(), target.files);
  if (blocking.length) stop(`Not everything is ready. See: bun run online\n${blocking.map((line) => `  - ${line}`).join("\n")}`);
} else {
  console.log(`This stays on this PC (http://${serverStack.address}), because there is no deploy/online.env.\n`);
}

if (wanted === "back") {
  if (!target) process.exit(linux(["./server/release.sh", "back"], { mayFail: true }).status ?? 1);
  await confirm();
  reach(target.server, { setUp: true });
  releaseThere(target.server, "back");
  const problem = await checkPublic(target.site);
  if (problem) stop(`The server went back, but the site isn't right from outside. ${problem}`);
  process.exit(0);
}

const tags = String(git("tag", "--list", "v*", "--sort=-version:refname")).split("\n").filter(Boolean);
const last = tags[0]?.slice(1);
const again = releasedAgain(wanted, tags, !!target);
if (last && !again && !isNewer(wanted, last)) stop(`${last} is already released. Pick a higher number than that.`);
if (!again && String(git("status", "--porcelain")).trim()) stop("There are changes that aren't committed. A release is made from a commit, so commit them first.");
const notes = again ? [] : readdirSync(notesDir).filter((file) => file.endsWith(".md") && file !== "README.md").sort();
if (!again && !notes.length) stop("There are no notes in docs/next-release/, so there is nothing new to release.");
const commit = again ? `v${wanted}` : String(git("rev-parse", "--short", "HEAD")).trim();

console.log(again ? `Version ${wanted} is released already. It goes to the server again, as it was.\n` : `Version ${wanted}, from commit ${commit}, with ${notes.length} notes.\n`);
if (target) {
  await confirm();
  // Before the long checks, so a server that can't be reached stops it at once.
  reach(target.server, { setUp: true });
}
function build() {
  console.log("\nBuilding the image from the commit...");
  linux(["docker", "build", "--quiet", "--file", "deploy/Dockerfile", "--build-arg", `APP_VERSION=${wanted}`, "--label", `commit=${commit}`, "--tag", `patria-learn:${wanted}`, "-"], {
    input: git("archive", "--format=tar", commit),
    stdio: ["pipe", "inherit", "inherit"],
  });
}
if (!again) {
  run("bun", "run", "check");
  run("bun", "run", "test");
  run("bun", "run", "test:migrations");
  build();
  run("bun", "run", "test:site", wanted);
} else if (linux(["docker", "image", "inspect", `patria-learn:${wanted}`], { mayFail: true, stdio: "ignore" }).status !== 0) {
  // The image that was tested is gone from this PC. The tag holds the same source.
  build();
}

if (target) {
  sendFiles(target, commit);
  await sendImage(target.server, wanted);
  releaseThere(target.server, wanted);
} else {
  ensureSettings(serverStack);
  if (linux(["./server/release.sh", wanted], { mayFail: true }).status !== 0) process.exit(1);
}

/** Moves the notes to the list of changes and gives the commit its tag. */
function record() {
  const changes = join(root, "docs/changes.md");
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date());
  writeFileSync(changes, addRelease(readFileSync(changes, "utf8"), wanted, date, notes.map((file) => ({ file, text: readFileSync(join(notesDir, file), "utf8") }))));
  for (const file of notes) rmSync(join(notesDir, file));
  const left = recordRelease(root, wanted);
  if (left.length) {
    stop(`Version ${wanted} is online, but Git didn't record it. Until it has the tag, the checks don't know it was released. Fix the problem above, then run:\n  ${left.join("\n  ")}`);
  }
}
// Only now is it really released, so only now does the list say so.
if (!again) record();
const reminder = pushReminder(root);
if (reminder) console.log(`\n${reminder}`);
if (target) {
  const problem = await checkPublic(target.site, wanted);
  // It isn't taken back: the site inside works.
  if (problem) stop(`Version ${wanted} is released and works on the server, but not from outside. ${problem}`);
}
console.log(`\nReleased ${wanted}. The site is at ${target ? target.site : `http://${serverStack.address}`}`);
