import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";

/**
 * A release moves the notes into docs/changes.md and deletes them, so a link to one would break.
 * `path` is from the project's folder.
 */
export const isNote = (path: string) => /^docs\/next-release\/(?!README\.md$)./.test(path);

/** Links between the docs that lead nowhere, now or after a release. `files` are paths inside `root`. */
export function linkProblems(files: string[], root = "."): string[] {
  return files.flatMap((file) => {
    const text = readFileSync(join(root, file), "utf8").replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
    return [...text.matchAll(/\]\(([^)\s]+)\)/g)]
      .map((match) => match[1]!.split("#")[0]!)
      .filter((link) => link && !/^[a-z]+:/i.test(link))
      .flatMap((link) => {
        const target = posix.join(posix.dirname(file), decodeURIComponent(link));
        if (!existsSync(join(root, target))) return [`${file} links to ${link}, which doesn't exist. Fix the link`];
        // Between notes a plain file name is fine: the release keeps only its words.
        if (!isNote(target) || (isNote(file) && !link.includes("/"))) return [];
        const instead = isNote(file) ? "Write only the file name" : "Link to docs/changes.md, or only name it";
        return [`${file} links to ${link}, a note that the next release deletes. ${instead}`];
      });
  });
}

export function agentsProblems(text: string): string[] {
  const lines = text.trimEnd().split("\n").length;
  return lines < 150 ? [] : [`AGENTS.md has ${lines} lines. Keep it under 150, and move details into docs/`];
}
