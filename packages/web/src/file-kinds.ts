/**
 * The kinds of file a lesson can offer for download. The browser, the server and the page that shows lessons all read
 * this list. docs/decisions/017-files.md says why these, and no others.
 */
export const fileKinds = {
  pdf: { ending: ".pdf", type: "application/pdf" },
  docx: { ending: ".docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  // Text is only taken as UTF-8, so that is what a browser is told it is.
  txt: { ending: ".txt", type: "text/plain; charset=utf-8" },
  md: { ending: ".md", type: "text/markdown; charset=utf-8" },
  csv: { ending: ".csv", type: "text/csv; charset=utf-8" },
} as const;

export type FileKind = keyof typeof fileKinds;

export const isFileKind = (value: unknown): value is FileKind => typeof value === "string" && Object.hasOwn(fileKinds, value);

/** What a file is said to be by the end of its name, or undefined when lessons don't take it. */
export function kindOfName(name: string): FileKind | undefined {
  const lower = name.toLowerCase();
  return (Object.keys(fileKinds) as FileKind[]).find((kind) => lower.endsWith(fileKinds[kind].ending) && lower.length > fileKinds[kind].ending.length);
}

/** For a file picker: the endings it offers. */
export const fileEndings = Object.values(fileKinds).map((kind) => kind.ending).join(",");
