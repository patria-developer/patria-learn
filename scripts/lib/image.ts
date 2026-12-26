/** Where the images that GitHub builds are kept, and how `bun run release` reads what it is asked. */

/** The words after `bun run release`. The flags may stand anywhere. */
export function releaseArgs(args: string[]) {
  const [wanted = ""] = args.filter((arg) => arg !== "--yes" && arg !== "--build-here");
  return { wanted, yes: args.includes("--yes"), buildHere: args.includes("--build-here") };
}

/**
 * What stands before `:<version>` in the name of an image: GitHub's image store and the repository, in small
 * letters, from the address of `origin`. `override` is PATRIA_IMAGES. Nothing when the address isn't GitHub's.
 */
export function imagesAt(remote: string, override = ""): string | undefined {
  const own = override.trim().replace(/\/+$/, "");
  if (own) return own;
  const found = /^(?:https:\/\/(?:[^/@]+@)?github\.com\/|git@github\.com:)([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(remote.trim());
  if (found) return `ghcr.io/${found[1]}/${found[2]}`.toLowerCase();
}

/** Why `docker pull` failed, from what Docker said. `images` is where it was fetched from: its first part is the image store. */
export function whyNotFetched(said: string, images = "ghcr.io") {
  if (/not found|manifest unknown|name unknown/i.test(said)) return "There is no such image there.";
  if (/denied|unauthorized|forbidden/i.test(said)) return `It is only handed out to a sign-in that may read it. Sign Docker in with one (docker login ${images.split("/")[0]}), or make the package public.`;
  if (/dial tcp|no such host|connection (refused|reset)|timeout|timed out|unreachable/i.test(said)) return "That address can't be reached.";
  return "Docker couldn't do it.";
}
