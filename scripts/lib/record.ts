/** Making a version in Git: its number, its notes in docs/changes.md, its commit and its tag. */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addRelease, type Note } from "./changes";
import { nextVersion } from "./version";

const notesFolder = "docs/next-release";

function git(folder: string, ...args: string[]) {
  const { status, stdout, stderr } = spawnSync("git", args, { cwd: folder, encoding: "utf8", maxBuffer: 1e9 });
  if (status !== 0) throw new Error(`git ${args.join(" ")} failed: ${stderr}`);
  return stdout;
}

/**
 * Asks the copy elsewhere for its tags: a version made on GitHub has its tag there first. The files in the folder
 * stay as they are. Without a copy elsewhere, or without a way to reach it, the tags of this PC have to do.
 */
export function fetchTags(folder: string) {
  const { stdout } = spawnSync("git", ["remote"], { cwd: folder, encoding: "utf8" });
  if (!stdout.split("\n").includes("origin")) return;
  spawnSync("git", ["fetch", "--quiet", "--tags", "origin"], { cwd: folder, stdio: "ignore", timeout: 60_000 });
}

/** Git's tags that may be versions. */
export const tagsOf = (folder: string) => git(folder, "tag", "--list", "v*").split("\n").filter(Boolean);

export interface Plan {
  version: string;
  /** Nothing has a tag yet. */
  first: boolean;
  /** The commit the image is built from. */
  commit: string;
  notes: Note[];
}

/** What `bun run cut <wanted>` would make from this folder, or why it can't. Changes nothing. */
export function planVersion(folder: string, wanted: string): Plan | { problem: string } {
  const chosen = nextVersion(wanted, tagsOf(folder));
  if (chosen.problem !== undefined) return chosen;
  if (git(folder, "status", "--porcelain").trim()) return { problem: "There are changes that aren't committed. A version is made from a commit, so commit them first." };
  const files = readdirSync(join(folder, notesFolder)).filter((file) => file.endsWith(".md") && file !== "README.md").sort();
  if (!files.length) return { problem: "There are no notes in docs/next-release/, so there is nothing new to make a version of." };
  const notes = files.map((file) => ({ file, text: readFileSync(join(folder, notesFolder, file), "utf8") }));
  return { version: chosen.version, first: !!chosen.first, commit: git(folder, "rev-parse", "--short", "HEAD").trim(), notes };
}

/** What to say after a version is made when there is a copy elsewhere. A plain push leaves the tags behind, and a version is put online from its tag. */
export function pushReminder(folder: string) {
  const { stdout } = spawnSync("git", ["remote"], { cwd: folder, encoding: "utf8" });
  if (stdout.trim()) return "Send the version to the copy elsewhere, with its tag: git push --follow-tags";
}

/**
 * Moves the notes to docs/changes.md, commits that and gives the commit the version's tag. The commit changes
 * only files in docs/, which no image holds: the image built from the commit before it is the image of the tag.
 * Returns the commands that are still to do when Git refuses one. An empty list means that all of it worked.
 */
export function recordVersion(folder: string, { version, notes }: Pick<Plan, "version" | "notes">, date: string): string[] {
  const changes = join(folder, "docs/changes.md");
  writeFileSync(changes, addRelease(readFileSync(changes, "utf8"), version, date, notes));
  for (const { file } of notes) rmSync(join(folder, notesFolder, file));
  const steps = [
    ["add", "docs/changes.md", notesFolder],
    ["commit", "--quiet", "--message", `Version ${version}`, "--message", "no note: the notes of this version moved to docs/changes.md"],
    ["tag", "--annotate", `v${version}`, "--message", `Version ${version}`],
  ];
  while (steps.length && spawnSync("git", steps[0]!, { cwd: folder, stdio: "inherit" }).status === 0) steps.shift();
  return steps.map((step) => `git ${step.map((part) => (/\s/.test(part) ? `"${part}"` : part)).join(" ")}`);
}
