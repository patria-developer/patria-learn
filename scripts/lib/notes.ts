/** The rule: every commit brings its own note, or says why it doesn't need one. */

const note = /^docs\/next-release\/(?!README\.md$)[^/]+\.md$/;

/** `files` are the files the commit adds or changes, not the ones it deletes. */
export function noteProblem(message: string, files: string[]): string | undefined {
  if (files.some((file) => note.test(file))) return;
  // Git shows the diff under this line (commit.verbose). Lines starting with "#" can't match below.
  const text = message.split(/^# -+ >8 -+$/m)[0]!;
  const reason = /^no note:(.*)$/im.exec(text)?.[1]?.trim();
  if (reason === undefined) {
    return 'has no note. Add one in docs/next-release/, or write a line like "no note: only fixes a typo" in the commit message';
  }
  if (!isReason(reason)) return 'says "no note:" but not why';
}

const isReason = (text: string) => /\p{L}{3,}/u.test(text);

/**
 * The same rule for commits already made. One that broke it can't be changed safely,
 * so a later commit can make up for it with `no note for <id>: <reason>`.
 * `messages` are the messages of all commits since the last version.
 */
export function historyProblems(commits: Commit[], messages: string): string[] {
  const repaired = [...messages.matchAll(/^no note for ([0-9a-f]{7,40}):(.*)$/gim)]
    .filter((match) => isReason(match[2]!))
    .map((match) => match[1]!.toLowerCase());
  return commits.flatMap(({ id, message, files }) => {
    const problem = noteProblem(message, files);
    if (!problem || repaired.some((start) => id.startsWith(start))) return [];
    const short = id.slice(0, 7);
    const what = problem.startsWith("says") ? problem : "has no note";
    return [
      `commit ${short} "${message.split("\n")[0]}" ${what}. Put the line "no note for ${short}: <why it needs none>" in the message of a later commit (git commit --allow-empty makes one; it also needs its own "no note:" line)`,
    ];
  });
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
