/** Sends a file for readers to download from the browser to the site, and says in words what went wrong. */
import { checkFile, type CheckProblem } from "./file-check";
import { kindOfName, type FileKind } from "./file-kinds";
import { limits } from "./limits";

const megabytes = (bytes: number) => Math.round(bytes / 100_000) / 10;
const largest = megabytes(limits.fileBytes);

const words = {
  "signed-out": "You're signed out. Sign in again in a new tab, then come back here and add the file again.",
  "not-mentor": "You aren't a mentor any more, so no file can be added here.",
  empty: "This file is empty. Choose another one.",
  "not-allowed": "This kind of file can't be added. Choose a PDF, a Word document (.docx), or a .txt, .md or .csv file. Slides and spreadsheets can be exported as a PDF: add that.",
  "not-pdf": "This file ends in .pdf, but it isn't a PDF. Export it as a PDF again and add that.",
  "not-docx": "This file ends in .docx, but it isn't a Word document. Save it again as .docx from Word or Google Docs and add that.",
  macros: "This document holds macros: small programs that could run on a reader's computer. Save it as .docx without macros and add that.",
  "not-text": "This file can't be read as text. Save it as UTF-8 text and add that.",
  "too-big": `This file is too large: the most is ${largest} MB. Make it smaller, or split it in two, and add those.`,
  "no-space": `There isn't enough room for this file: you can keep ${megabytes(limits.imageBytesPerMember)} MB of pictures and files. Take the ones you no longer need out of your lessons, save, then try again. One you added less than 24 hours ago still takes up room.`,
  failed: "The file couldn't be added. Wait a moment, then try again.",
  offline: "The file didn't reach the site. Check your internet connection, then try again.",
  unreadable: "Your browser couldn't read this file. Check that it is still where it was, then add it again.",
  stopped: "Adding the file was stopped.",
} satisfies Record<CheckProblem | "signed-out" | "not-mentor" | "no-space" | "failed" | "offline" | "unreadable" | "stopped", string>;

const isWord = (value: unknown): value is keyof typeof words => typeof value === "string" && Object.hasOwn(words, value);

type Sent = { status: number; answer: { id?: unknown; kind?: unknown; bytes?: unknown; problem?: unknown } | undefined };

/** Not `fetch`: only this tells how much has left, for a file that takes a minute on a slow connection. */
function send(file: File, signal: AbortSignal | undefined, onProgress: ((sent: number) => void) | undefined) {
  return new Promise<Sent>((resolve, reject) => {
    const request = new XMLHttpRequest();
    // Behind the "?", so the name stays out of the server's log.
    request.open("POST", `/api/files?name=${encodeURIComponent(file.name)}`);
    request.setRequestHeader("Content-Type", "application/octet-stream");
    request.upload.onprogress = (event) => onProgress?.(event.loaded);
    request.onload = () => {
      let answer: Sent["answer"];
      try {
        // nginx can answer by itself, and not in JSON.
        answer = JSON.parse(request.responseText) as Sent["answer"];
      } catch {
        answer = undefined;
      }
      resolve({ status: request.status, answer: typeof answer === "object" && answer !== null ? answer : undefined });
    };
    request.onerror = request.onabort = request.ontimeout = () => reject(new Error("not sent"));
    signal?.addEventListener("abort", () => request.abort());
    if (signal?.aborted) return reject(new Error("stopped"));
    request.send(file);
  });
}

export async function uploadFile(file: File, { signal, onProgress }: { signal?: AbortSignal; onProgress?: (sent: number) => void } = {}): Promise<{ id: string; kind: FileKind; bytes: number } | { problem: string }> {
  try {
    // Said before it is read: a file of gigabytes would fill the browser's memory first.
    if (file.size > limits.fileBytes) {
      const kind = checkFile(file.name, new Uint8Array(1));
      if ("problem" in kind && kind.problem === "not-allowed") return { problem: words["not-allowed"] };
      return { problem: `This file is ${megabytes(file.size)} MB, and the most is ${largest} MB. Make it smaller, or split it in two, and add those.` };
    }
    // A folder, dropped on the text, has no ending and can't be read. Said as what it is, before it is tried.
    if (!kindOfName(file.name)) return { problem: file.size ? words["not-allowed"] : words.empty };
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      return { problem: words.unreadable };
    }
    // Checked here as the server will, so nobody waits for a file to arrive that is refused anyway.
    const checked = checkFile(file.name, bytes);
    if ("problem" in checked) return { problem: words[checked.problem] };
    const { status, answer } = await send(file, signal, onProgress);
    if (status >= 200 && status < 300 && typeof answer?.id === "string" && answer.kind === checked.kind && typeof answer.bytes === "number") {
      return { id: answer.id, kind: checked.kind, bytes: answer.bytes };
    }
    if (isWord(answer?.problem)) return { problem: words[answer.problem] };
    return { problem: status === 413 ? words["too-big"] : words.failed };
  } catch {
    return { problem: signal?.aborted ? words.stopped : words.offline };
  }
}
