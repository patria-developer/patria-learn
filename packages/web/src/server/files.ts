/**
 * Files readers download from a lesson. A file is stored as it was sent: the server can't write a PDF or a Word
 * document anew, as it does with a picture. So it only takes kinds it can check, and only ever hands one out as a
 * download. docs/decisions/017-files.md says why, and what was measured.
 */
import { isUtf8 } from "node:buffer";
import { checkFile as check, type CheckProblem } from "../file-check";
import { fileKinds, isFileKind, type FileKind } from "../file-kinds";
import { cleanLine } from "../text";
import type { Member } from "./permissions";
import { keepUpload, readUpload } from "./uploads";

export { zipNames } from "../file-check";
export type FileProblem = CheckProblem | "no-space";

/** As the browser checks it, with Node's own way to tell UTF-8, which makes no copy of a large file. */
export const checkFile = (name: string, bytes: Uint8Array) => check(name, bytes, isUtf8);

/** Stores a file for this member. `name` is what the file is called on their device: only its ending is used. */
export async function addFile(member: Member, name: string, bytes: Uint8Array<ArrayBuffer>): Promise<{ id: string; kind: FileKind; bytes: number } | { problem: FileProblem }> {
  const checked = checkFile(name, bytes);
  if ("problem" in checked) return checked;
  const kept = await keepUpload(member, bytes, checked);
  return "problem" in kept ? kept : { id: kept.id, kind: checked.kind, bytes: bytes.byteLength };
}

/** A file this person may download, or undefined: see `readUpload`. */
export async function readFile(id: string, member: Member | undefined) {
  const file = await readUpload(id, member, "file");
  // A kind that a later version added is not for this one to hand out.
  return file && isFileKind(file.kind) ? { ...file, kind: file.kind } : undefined;
}

/**
 * What a download is called on the reader's device: the name its card shows, with the ending of what the file really
 * is. Without anything a file name can't hold, on any system.
 */
export function downloadName(asked: string | null | undefined, kind: FileKind) {
  const { ending } = fileKinds[kind];
  // Also without the signs that turn the direction of the text: with one, a name can look as if it ended differently.
  const spaced = cleanLine(asked ?? "")
    .replace(/[\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const bare = spaced.slice(-ending.length).toLowerCase() === ending ? spaced.slice(0, -ending.length) : spaced;
  const edges = (text: string) => text.replace(/^[.\s]+|[.\s]+$/g, "");
  // Cut between letters, never inside one: half an emoji is not text, and half a flag is another sign.
  const letters = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(edges(bare))].slice(0, 100);
  const name = edges(letters.map((letter) => letter.segment).join(""));
  return `${name || "file"}${ending}`;
}

/** The header that makes a browser save the file under that name, and never show it. Old browsers read the first name, new ones the second. */
export function asDownload(name: string) {
  const plain = name.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  // Half a letter can't be written in a header at all.
  const exact = encodeURIComponent(name.replace(/\p{Cs}/gu, "_")).replace(/['()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${plain}"; filename*=UTF-8''${exact}`;
}
