import { spawnSync } from "node:child_process";

/** What to say after a release when there is a copy elsewhere. A plain push leaves the tags behind, and a new server is built from them. */
export function pushReminder(folder: string) {
  const { stdout } = spawnSync("git", ["remote"], { cwd: folder, encoding: "utf8" });
  if (stdout.trim()) return "Send the release to the copy elsewhere, with its tags: git push --follow-tags";
}

/**
 * Commits the moved notes of a release and gives it its tag.
 * Returns the commands that are still to do when Git refuses one. An empty list means that all of it worked.
 */
export function recordRelease(folder: string, version: string): string[] {
  const steps = [
    ["add", "docs/changes.md", "docs/next-release"],
    ["commit", "--quiet", "--message", `Release ${version}`, "--message", "no note: the notes of this release moved to docs/changes.md"],
    ["tag", "--annotate", `v${version}`, "--message", `Release ${version}`],
  ];
  while (steps.length && spawnSync("git", steps[0]!, { cwd: folder, stdio: "inherit" }).status === 0) steps.shift();
  return steps.map((step) => `git ${step.map((part) => (/\s/.test(part) ? `"${part}"` : part)).join(" ")}`);
}
