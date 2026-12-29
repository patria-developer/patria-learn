/** Sends a picture from the browser to the site, and says in words what went wrong. */
import { limits } from "./limits";

const megabytes = (bytes: number) => Math.round(bytes / 100_000) / 10;
const largest = megabytes(limits.imageBytes);

const words = {
  "signed-out": "You're signed out. Sign in again in a new tab, then come back here and add the picture again.",
  "not-mentor": "You aren't a mentor any more, so no picture can be added here.",
  "too-big": `This picture is too large. It can be at most ${largest} MB and ${limits.imagePixels / 1_000_000} megapixels, and a moving GIF counts all its frames together, at most 1000 of them. Make it smaller or shorter, then try again.`,
  "not-a-picture": "This file can't be used. Choose a JPEG, PNG, WebP or GIF picture. If it is one of these, it may be damaged: take a screenshot of it, or save a new copy, and add that.",
  "no-space": `There isn't enough room for this picture: you can keep ${megabytes(limits.imageBytesPerMember)} MB of pictures and files, in lessons and on covers. Take the ones you no longer need out of your lessons or off your courses, save, then try again. One you added less than 24 hours ago still takes up room.`,
  failed: "The picture couldn't be added. Wait a moment, then try again.",
  offline: "The picture didn't reach the site. Check your internet connection, then try again.",
  stopped: "Adding the picture was stopped.",
  empty: "This file is empty. Choose another one.",
  heic: "This is a HEIC photo, a kind the site can't read yet. Save or export it as a JPEG and add that. On an iPhone you can also take new photos as JPEG: Settings, Camera, Formats, Most Compatible.",
};

const isWord = (value: unknown): value is keyof typeof words => typeof value === "string" && Object.hasOwn(words, value);

/** Phones often store photos as HEIC, under that name or another. The brand is in the first bytes. */
async function isHeic(file: File) {
  if (/^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name)) return true;
  const start = new TextDecoder("latin1").decode(await file.slice(4, 12).arrayBuffer());
  return /^ftyp(hei[cxms]|hev[cx]|mif1|msf1)/.test(start);
}

export async function uploadImage(file: File, signal?: AbortSignal): Promise<{ id: string; width: number; height: number } | { problem: string }> {
  try {
    if (file.size === 0) return { problem: words.empty };
    if (await isHeic(file)) return { problem: words.heic };
    // Said here, so nobody waits for a file to arrive that is refused anyway.
    if (file.size > limits.imageBytes) {
      return { problem: `This file is ${megabytes(file.size)} MB, and the most is ${largest} MB. Make the picture smaller, or take a screenshot of it, and add that.` };
    }
    const response = await fetch("/api/images", { method: "POST", body: file, signal, headers: { "Content-Type": "application/octet-stream" } });
    // nginx can answer by itself, and not in JSON.
    const answer = (await response.json().catch(() => undefined)) as { id?: unknown; width?: unknown; height?: unknown; problem?: unknown } | undefined;
    if (response.ok && typeof answer?.id === "string" && typeof answer.width === "number" && typeof answer.height === "number") {
      return { id: answer.id, width: answer.width, height: answer.height };
    }
    if (isWord(answer?.problem)) return { problem: words[answer.problem] };
    return { problem: response.status === 413 ? words["too-big"] : words.failed };
  } catch {
    return { problem: signal?.aborted ? words.stopped : words.offline };
  }
}
