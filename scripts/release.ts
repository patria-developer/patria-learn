/**
 * `bun run release 0.1.0`: puts a version online that `bun run cut` made, with deploy/server/release.sh.
 * `bun run release latest`: the newest version.
 * `bun run release back`: starts the version that was online before.
 *
 * `--yes` doesn't ask for the version again. `--build-here` is for when GitHub can't be reached: see below.
 *
 * The image is the one that was tested when the version was made. When this PC doesn't have it, it is fetched
 * from where GitHub keeps it (ghcr.io, or PATRIA_IMAGES) and then sent on. The server fetches nothing itself.
 * `--build-here` builds it on this PC from the version's tag instead of fetching.
 *
 * With deploy/online.env it goes to the server named there, over SSH: the image and the setup files of the
 * version's tag are copied, and release.sh runs there. Without that file, everything stays on this PC.
 * It tests nothing and records nothing: `bun run cut` did both. So any version can go online again, such as
 * after a changed setting, after going back or on a new server.
 */
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { imagesAt, releaseArgs, whyNotFetched } from "./lib/image";
import { checkOnline } from "./lib/online";
import { fetchTags, tagsOf } from "./lib/record";
import { checkPublic, exampleSettings, online, reach, releaseThere, sendFiles, sendImage, stop } from "./lib/server";
import { buildFromCommit, ensureSettings, linux, root, serverStack } from "./lib/stack";
import { versionToRelease } from "./lib/version";

const { wanted, yes, buildHere } = releaseArgs(process.argv.slice(2));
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

/** Gets the image of a version from where GitHub keeps it, under the name the rest of the release uses. */
function fetchImage(version: string) {
  const instead = `To build it on this PC from the tag instead: bun run release ${version} --build-here`;
  const origin = spawnSync("git", ["remote", "get-url", "origin"], { cwd: root, encoding: "utf8" });
  const images = imagesAt(origin.stdout ?? "", process.env.PATRIA_IMAGES);
  if (!images) stop(`This PC doesn't have the image of this version, and there is nowhere to fetch it from: this repository has no "origin" on GitHub. Nothing was changed.\n${instead}`);
  const from = `${images}:${version}`;
  console.log(`This PC doesn't have the image of this version. Fetching it from ${from}...`);
  const pulled = linux(["docker", "pull", from], { mayFail: true, stdio: ["ignore", "inherit", "pipe"] });
  if (pulled.status !== 0) {
    const said = String(pulled.stderr ?? "").replaceAll("\0", "").trim();
    stop(`Couldn't fetch ${from}. ${whyNotFetched(said, images)} Nothing was changed.\nDocker said: ${said.split("\n").at(-1)}\n${instead}`);
  }
  linux(["docker", "tag", from, `patria-learn:${version}`]);
}

// A version made on GitHub is known here once its tag is.
if (wanted !== "back") fetchTags(root);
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
  // Before the image is fetched or built, so a server that can't be reached stops it at once.
  reach(target.server, { setUp: true });
}
if (linux(["docker", "image", "inspect", `patria-learn:${version}`], { mayFail: true, stdio: "ignore" }).status !== 0) {
  if (buildHere) {
    // The tag holds the same source as the image that was tested.
    console.log("This PC doesn't have the image of this version. Building it from the tag...");
    buildFromCommit(version, tag);
  } else fetchImage(version);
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
