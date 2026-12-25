/**
 * `bun run release 0.1.0`: puts a version online that `bun run cut` made, with deploy/server/release.sh.
 * `bun run release latest`: the newest version.
 * `bun run release back`: starts the version that was online before.
 *
 * With deploy/online.env it goes to the server named there, over SSH: the image and the setup files of the
 * version's tag are copied, and release.sh runs there. Without that file, everything stays on this PC.
 * It tests nothing and records nothing: `bun run cut` did both. So any version can go online again, such as
 * after a changed setting, after going back or on a new server.
 */
import { createInterface } from "node:readline/promises";
import { checkOnline } from "./lib/online";
import { tagsOf } from "./lib/record";
import { checkPublic, exampleSettings, online, reach, releaseThere, sendFiles, sendImage, stop } from "./lib/server";
import { buildFromCommit, ensureSettings, linux, root, serverStack } from "./lib/stack";
import { versionToRelease } from "./lib/version";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const [wanted = ""] = args.filter((arg) => arg !== "--yes");
const target = online();

/** Going online is asked for twice. */
async function confirm(word: string) {
  if (yes) return;
  if (!process.stdin.isTTY) stop("Nobody can be asked here. Add --yes to go online.");
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  const typed = (await lines.question(`Type ${word} once more to go online: `)).trim();
  lines.close();
  if (typed !== word) stop("Not the same. Nothing was changed.");
}

const chosen = wanted === "back" ? { version: "" } : versionToRelease(wanted, tagsOf(root));
if (chosen.problem !== undefined) stop(chosen.problem);
const { version } = chosen;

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
  await confirm(wanted);
  reach(target.server, { setUp: true });
  releaseThere(target.server, "back");
  const problem = await checkPublic(target.site);
  if (problem) stop(`The server went back, but the site isn't right from outside. ${problem}`);
  process.exit(0);
}

const tag = `v${version}`;
console.log(`Version ${version}, as it was tagged.\n`);
if (target) {
  await confirm(version);
  // Before the build, so a server that can't be reached stops it at once.
  reach(target.server, { setUp: true });
}
if (linux(["docker", "image", "inspect", `patria-learn:${version}`], { mayFail: true, stdio: "ignore" }).status !== 0) {
  // The image that was tested isn't on this PC. The tag holds the same source.
  console.log("This PC doesn't have the image of this version. Building it from the tag...");
  buildFromCommit(version, tag);
}

if (target) {
  sendFiles(target, tag);
  await sendImage(target.server, version);
  releaseThere(target.server, version);
  const problem = await checkPublic(target.site, version);
  // It isn't taken back: the site inside works.
  if (problem) stop(`Version ${version} works on the server, but not from outside. ${problem}`);
} else {
  ensureSettings(serverStack);
  if (linux(["./server/release.sh", version], { mayFail: true }).status !== 0) process.exit(1);
}
console.log(`\nReleased ${version}. The site is at ${target ? target.site : `http://${serverStack.address}`}`);
