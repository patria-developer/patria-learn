export interface Note {
  file: string;
  text: string;
}

/** Puts the notes of a release at the top of docs/changes.md. */
export function addRelease(changes: string, version: string, date: string, notes: Note[]): string {
  const entry = notes
    .map(({ text }) =>
      text
        .trim()
        // One level down twice: the version is the ## heading.
        .replace(/^(#+) /gm, "##$1 ")
        // The notes sat one folder deeper. A link to another note leads nowhere now, so only its words stay.
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (link, words, to) =>
          to.startsWith("../") ? `[${words}](${to.slice(3)})` : /^([a-z]+:|#)/i.test(to) ? link : words,
        ),
    )
    .join("\n\n");
  const start = changes.search(/^## |^Nothing has been released yet\./m);
  const intro = (start < 0 ? changes : changes.slice(0, start)).trimEnd();
  const older = (start < 0 ? "" : changes.slice(start)).replace(/^Nothing has been released yet\.\n*/, "").trim();
  return `${intro}\n\n## ${version}, ${date}\n\n${entry}\n${older && `\n${older}\n`}`;
}

/** Compares two versions like 0.10.2. */
export function isNewer(version: string, than: string): boolean {
  const [a, b] = [version, than].map((v) => v.split(".").map(Number));
  for (const i of [0, 1, 2]) if (a![i] !== b![i]) return a![i]! > b![i]!;
  return false;
}
