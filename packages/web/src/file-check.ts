/**
 * Whether a lesson takes a file, by its name and its bytes. The browser asks before it sends anything, so nobody waits
 * for a large file to arrive that is refused anyway. The server asks again: what it stores is only what it checked.
 */
import { kindOfName, type FileKind } from "./file-kinds";
import { limits } from "./limits";

export type CheckProblem = "empty" | "not-allowed" | "too-big" | "not-pdf" | "not-docx" | "macros" | "not-text";

const startsWith = (bytes: Uint8Array, text: string) => [...text].every((letter, place) => bytes[place] === letter.charCodeAt(0));

/**
 * The names of the files inside a zip, or undefined when it isn't one we can read. They are read from the list at the
 * end of the zip. Nothing is unpacked.
 *
 * The record after the list says where the list starts, how long it is and how many files it names. Programs that open
 * a zip don't all go by the same one of those, so a zip in which they disagree can show each of them other files. Such
 * a zip isn't read: the list has to start where the record says, hold as many files as it says, and end where the
 * record starts, and the record has to end where the zip ends.
 */
export function zipNames(bytes: Uint8Array): string[] | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = bytes.byteLength;
  // The record is at the very end, before a comment of at most 65,535 bytes.
  const stop = Math.max(0, size - 22 - 0xffff);
  let end = size - 22;
  while (end >= stop && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < stop) return undefined;
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  // A zip of over 4 GB or 65,535 files says so with these. No document is one.
  if (count === 0xffff || at === 0xffffffff) return undefined;
  if (view.getUint16(end + 8, true) !== count || view.getUint32(end + 12, true) !== end - at || end + 22 + view.getUint16(end + 20, true) !== size) return undefined;
  const names: string[] = [];
  const decoder = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (at + 46 > end || view.getUint32(at, true) !== 0x02014b50) return undefined;
    const name = view.getUint16(at + 28, true);
    const next = at + 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (next > end) return undefined;
    names.push(decoder.decode(bytes.subarray(at + 46, at + 46 + name)));
    at = next;
  }
  return at === end ? names : undefined;
}

/** What is wrong with a Word document, if anything. */
function docxProblem(bytes: Uint8Array): "not-docx" | "macros" | undefined {
  const names = startsWith(bytes, "PK\x03\x04") ? zipNames(bytes) : undefined;
  // The text is in "word/document.xml". Some programs number it: "word/document2.xml".
  if (!names?.some((name) => /^word\/document\d*\.xml$/.test(name)) || !names.includes("[Content_Types].xml")) return "not-docx";
  // Macros are small programs. Word keeps them in this part, whatever the file is called.
  if (names.some((name) => name.toLowerCase().endsWith("vbaproject.bin"))) return "macros";
}

/** Whether the bytes are text in UTF-8. The server has a quicker way to tell, and passes it in. */
function decodes(bytes: Uint8Array) {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/**
 * What the file is, or why a lesson doesn't take it. The end of its name says what it claims to be, and its bytes have
 * to agree: a PDF starts as one, a Word document is a zip with a document and without macros, and text is UTF-8.
 */
export function checkFile(name: string, bytes: Uint8Array, isUtf8: (bytes: Uint8Array) => boolean = decodes): { kind: FileKind } | { problem: CheckProblem } {
  if (!bytes.byteLength) return { problem: "empty" };
  const kind = kindOfName(name);
  if (!kind) return { problem: "not-allowed" };
  if (bytes.byteLength > limits.fileBytes) return { problem: "too-big" };
  if (kind === "pdf") return startsWith(bytes, "%PDF-") ? { kind } : { problem: "not-pdf" };
  if (kind === "docx") {
    const problem = docxProblem(bytes);
    return problem ? { problem } : { kind };
  }
  // The character NUL is in no text, and in nearly every file that isn't one.
  return isUtf8(bytes) && !bytes.includes(0) ? { kind } : { problem: "not-text" };
}
