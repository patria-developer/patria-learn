/** The rule: every commit brings its own note, or says why it doesn't need one. */

const note = /^docs\/next-release\/(?!README\.md$)[^/]+\.md$/;

/** `files` are the files the commit adds or changes, not the ones it deletes. */
export function noteProblem(message: string, files: string[]): string | undefined {
  if (files.some((file) => note.test(file))) return;
  const text = message
    .split(/^# -+ >8 -+$/m)[0]!
    .split("\n")
    .filter((line) => !line.startsWith("#"))
    .join("\n");
  const reason = /^no note:(.*)$/im.exec(text)?.[1]?.trim();
  if (reason === undefined) {
    return 'has no note. Add one in docs/next-release/, or write a line like "no note: only fixes a typo" in the commit message';
  }
  if (!/\p{L}{3,}/u.test(reason)) return 'says "no note:" but not why';
}

export interface Commit {
  id: string;
  message: string;
  files: string[];
}

/** Reads `git log --no-merges --name-status --format=%x01%h%x02%B%x03`. */
export function parseLog(log: string): Commit[] {
  return log
    .split("\u0001")
    .slice(1)
    .map((entry) => {
      const [id = "", rest = ""] = entry.split("\u0002");
      const [message = "", names = ""] = rest.split("\u0003");
      const files = names
        .split("\n")
        .map((line) => line.split("\t"))
        .filter(([status]) => status && !status.startsWith("D"))
        .map((parts) => parts.at(-1)!);
      return { id, message, files };
    });
}
