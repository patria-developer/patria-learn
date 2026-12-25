/**
 * `bun run cut patch` (or `minor`, `major`, or a number such as 0.1.0): makes a version and puts nothing online.
 * It tests the commit, builds the image `patria-learn:<version>` from it, clicks through that image, moves the
 * notes to docs/changes.md and gives the version its tag. `bun run release <version>` puts it online.
 * `--dry-run` only says which version it would make, from which commit and with which notes.
 *
 * It asks nothing, so it also runs where nobody sits: on any machine with Bun, Node, Git and Docker.
 */
import { spawnSync } from "node:child_process";
import { planVersion, pushReminder, recordVersion } from "./lib/record";
import { buildFromCommit, root } from "./lib/stack";

// The tests point this at a small project of their own.
const folder = process.env.PATRIA_CUT_FOLDER ?? root;
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const words = args.filter((arg) => arg !== "--dry-run");

function stop(message: string): never {
  console.error(`\nStopped. ${message}`);
  process.exit(1);
}
function run(...command: string[]) {
  const { status, error } = spawnSync(command[0]!, command.slice(1), { cwd: folder, stdio: "inherit" });
  if (error) throw error;
  if (status !== 0) stop(`"${command.join(" ")}" failed. No version was made.`);
}

if (words.length > 1 || words[0]?.startsWith("--")) stop("Say one version: bun run cut patch, minor or major, or a number: bun run cut 0.1.0. Add --dry-run to only look.");
const plan = planVersion(folder, words[0] ?? "");
if ("problem" in plan) stop(plan.problem);
const { version, commit, notes, first } = plan;

if (first) console.log("There is no version yet, so this is the first one.");
console.log(`Version ${version}, from commit ${commit}, with ${notes.length} ${notes.length === 1 ? "note" : "notes"}.`);
if (dryRun) {
  console.log(`\nThese would move to docs/changes.md, under "## ${version}":`);
  for (const { file, text } of notes) console.log(`  ${file}: ${/^#+ +(.*)$/m.exec(text)?.[1]?.trim() ?? "(no heading)"}`);
  console.log(`\nNothing was changed. Without --dry-run this is tested, built, committed and tagged as v${version}.`);
  process.exit(0);
}

run("bun", "run", "check");
run("bun", "run", "test");
run("bun", "run", "test:migrations");
console.log("\nBuilding the image from the commit...");
buildFromCommit(version, commit, folder);
run("bun", "run", "test:site", version);

// Only a version that passed gets its place in the list and its tag.
const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date());
const left = recordVersion(folder, plan, date);
if (left.length) {
  stop(`The image patria-learn:${version} is built and tested, but Git didn't record the version. Without its tag it can't go online. Fix the problem above, then run:\n  ${left.join("\n  ")}`);
}
const reminder = pushReminder(folder);
if (reminder) console.log(`\n${reminder}`);
console.log(`\nVersion ${version} is made. Nothing went online. To put it online: bun run release ${version}`);
