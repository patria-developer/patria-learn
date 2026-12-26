/**
 * Members' pictures. Every upload is made anew as a WebP, so what the site serves was written by the server, not by
 * whoever sent it. docs/decisions/012-images.md says why, and what was measured.
 */
import sharp from "sharp";
import { limits } from "../limits";
import type { Member } from "./permissions";
import { keepUpload, readUpload } from "./uploads";

export { cleanImages } from "./image-cleanup";

// One thread and no cache of earlier pictures: the server is small, and every picture is different.
sharp.concurrency(1);
sharp.cache(false);

export type ImageProblem = "too-big" | "not-a-picture" | "no-space";

/** An animation with more frames than this is refused, however small they are. */
export const mostFrames = 1000;
/** Seconds one picture may take, so it can't hold up all the others. */
const longest = 60;
/** The longest side a WebP can have. Only a very tall picture gets there. */
const tallest = 16_383;

const startsWith = (bytes: Uint8Array, text: string, at = 0) => [...text].every((letter, place) => bytes[at + place] === letter.charCodeAt(0));

/**
 * What the file is by its first bytes. Only these four reach sharp, which can also read SVG, TIFF, HEIC and more: code
 * that would then run on whatever anyone sends.
 */
function kindOf(bytes: Uint8Array) {
  if (startsWith(bytes, "\xff\xd8\xff")) return "jpeg";
  if (startsWith(bytes, "\x89PNG\r\n\x1a\n")) return "png";
  if (startsWith(bytes, "GIF87a") || startsWith(bytes, "GIF89a")) return "gif";
  if (startsWith(bytes, "RIFF") && startsWith(bytes, "WEBP", 8)) return "webp";
}

let queue: Promise<unknown> = Promise.resolve();
/** Pictures are worked on one after the other: two large ones at once would take twice the memory. */
function oneAtATime<Result>(work: () => Promise<Result>): Promise<Result> {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

/**
 * The picture as it is stored: turned the way the camera held it, at most `limits.imageWidth` wide, in WebP and without
 * the place, the camera or anything else the file said about itself. An animation keeps moving.
 */
async function remake(bytes: Uint8Array): Promise<{ data: Buffer; width: number; height: number } | { problem: "too-big" | "not-a-picture" }> {
  const kind = kindOf(bytes);
  if (!kind) return { problem: "not-a-picture" as const };
  try {
    // Only reads what the file says about itself. `pages: -1` counts the height of all frames together.
    const said = await sharp(bytes, { limitInputPixels: false, pages: -1 }).metadata();
    if (said.format !== kind) return { problem: "not-a-picture" as const };
    const frames = said.pages ?? 1;
    if (said.width * said.height > limits.imagePixels || frames > mostFrames) return { problem: "too-big" as const };
    const animated = frames > 1;
    let picture = sharp(bytes, { animated, failOn: "error", limitInputPixels: limits.imagePixels });
    // Frames can't be turned, and the cameras that need it don't make animations.
    if (!animated) picture = picture.autoOrient();
    const data = await picture
      .resize({ width: limits.imageWidth, height: tallest, fit: "inside", withoutEnlargement: true })
      // For an animation, 2 takes half the time of the usual 4 and makes files up to a tenth larger.
      .webp({ quality: 82, effort: animated ? 2 : 4 })
      .timeout({ seconds: longest })
      .toBuffer();
    // Read back without `pages`, so for an animation this is the size of one frame.
    const { width, height } = await sharp(data).metadata();
    return { data, width, height };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn("Images: a file couldn't be made into a picture:", reason);
    // Too much work for this server, not a damaged file.
    return { problem: reason.startsWith("timeout") ? ("too-big" as const) : ("not-a-picture" as const) };
  }
}

/** Stores a picture for this member. */
export async function addImage(member: Member, bytes: Uint8Array): Promise<{ id: string; width: number; height: number } | { problem: ImageProblem }> {
  if (bytes.byteLength > limits.imageBytes) return { problem: "too-big" };
  const made = await oneAtATime(() => remake(bytes));
  if ("problem" in made) return made;
  const { data, width, height } = made;
  const kept = await keepUpload(member, new Uint8Array(data), { width, height });
  return "problem" in kept ? kept : { id: kept.id, width, height };
}

/** A picture this person may see, or undefined: see `readUpload`. */
export const readImage = (id: string, member: Member | undefined) => readUpload(id, member, "picture");
