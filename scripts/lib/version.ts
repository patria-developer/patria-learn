/** Which number a version gets, and which version goes online. The tags `v1.2.3` are the versions that exist. */
import { isNewer } from "./changes";

const bumps = ["major", "minor", "patch"];
const isNumber = (text: string) => /^\d+\.\d+\.\d+$/.test(text);

/** The versions among Git's tags, newest first. Other tags that start with "v" don't count. */
export function versionsOf(tags: string[]): string[] {
  const numbers = tags.filter((tag) => isNumber(tag.slice(1)) && tag.startsWith("v")).map((tag) => tag.slice(1));
  return [...new Set(numbers)].sort((a, b) => (isNewer(a, b) ? -1 : isNewer(b, a) ? 1 : 0));
}

export type Chosen = { version: string; problem?: undefined } | { problem: string };

/**
 * The number of the version to make: `patch`, `minor` or `major` count up from the newest one, and a number is
 * taken as it is when it is newer. Before the first version, all three words give 0.1.0.
 */
export function nextVersion(wanted: string, tags: string[]): Chosen & { first?: boolean } {
  const [last] = versionsOf(tags);
  if (isNumber(wanted)) {
    if (last === wanted) return { problem: `Version ${wanted} is made already. Pick a higher number, or put it online: bun run release ${wanted}` };
    if (last && !isNewer(wanted, last)) return { problem: `${last} is the newest version. Pick a higher number than that.` };
    return { version: wanted, first: !last };
  }
  if (!bumps.includes(wanted)) return { problem: "Say which version to make: bun run cut patch, minor or major, or a number: bun run cut 0.1.0" };
  if (!last) return { version: "0.1.0", first: true };
  const parts = last.split(".").map(Number);
  const at = bumps.indexOf(wanted);
  return { version: parts.map((part, i) => (i < at ? part : i === at ? part + 1 : 0)).join(".") };
}

/** The version that `bun run release` puts online: one that is made already, or `latest` for the newest. */
export function versionToRelease(wanted: string, tags: string[]): Chosen {
  const made = versionsOf(tags);
  if (wanted === "latest") return made[0] ? { version: made[0] } : { problem: "There is no version yet. Make the first one with: bun run cut patch" };
  if (!isNumber(wanted)) return { problem: "Say which version: bun run release 0.1.0, bun run release latest, or: bun run release back" };
  if (!made.includes(wanted)) return { problem: `Version ${wanted} isn't made yet. Make it with: bun run cut ${wanted}` };
  return { version: wanted };
}
