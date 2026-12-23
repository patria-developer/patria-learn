/**
 * Members' pictures. Every upload is made anew as a WebP, so what the site serves was written by the server, not by
 * whoever sent it. docs/decisions/012-images.md says why, and what was measured.
 */
import { randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import sharp from "sharp";
import { isImageId } from "../lesson-json";
import { limits } from "../limits";
import { db } from "./db";
import { images, members } from "./db/schema";
import { deleteFiles, removeUnused, shownToReaders } from "./image-cleanup";
import type { Member } from "./permissions";
import { storage } from "./storage";

export { cleanImages } from "./image-cleanup";

// One thread and no cache of earlier pictures: the server is small, and every picture is different.
sharp.concurrency(1);
sharp.cache(false);

export type ImageProblem = "too-big" | "not-a-picture" | "no-space";

/** An animation with more frames than this is refused, however small they are. */
export const mostFrames = 1000;
/** Seconds one picture may take, so it can't hold up all the others. */
const longest = 60;
/** A picture uploaded this recently may be in a text that isn't saved yet, so running out of space doesn't remove it. */
const keptWhenFull = 24 * 60 * 60 * 1000;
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
  const image = { id: randomBytes(16).toString("hex"), width, height };
  // The file first and the row second, so a row never points at nothing.
  let saved = false;
  try {
    const { ok, status } = await storage("PUT", image.id, new Uint8Array(data));
    if (!ok) throw new Error(`the image storage answered ${status}`);
    const { full, removed } = await db().transaction(async (tx) => {
      // One upload of a member at a time gets past here, so two can't both take the last free space.
      await tx.select({ id: members.id }).from(members).where(eq(members.id, member.id)).for("update");
      const fits = async () => {
        const [{ used } = { used: 0 }] = await tx.select({ used: sql`coalesce(sum(${images.bytes}), 0)`.mapWith(Number) }).from(images).where(eq(images.memberId, member.id));
        return used + data.byteLength <= limits.imageBytesPerMember;
      };
      let removed: string[] = [];
      if (!(await fits())) {
        const gone = await removeUnused(tx, { memberId: member.id, uploadedBefore: new Date(Date.now() - keptWhenFull) });
        removed = gone.map((one) => one.id);
        // The unused ones stay removed, also when this one still doesn't fit.
        if (!(await fits())) return { full: true, removed };
      }
      await tx.insert(images).values({ ...image, memberId: member.id, bytes: data.byteLength });
      return { full: false, removed };
    });
    saved = !full;
    await deleteFiles(removed);
    return full ? { problem: "no-space" } : image;
  } finally {
    if (!saved) await deleteFiles([image.id]);
  }
}

/**
 * A picture this person may see, or undefined. Everyone may see it when a published course of the member who uploaded
 * it shows it. Otherwise only that member may.
 */
export async function readImage(id: string, member: Member | undefined) {
  if (!isImageId(id)) return undefined;
  const [image] = await db().select({ memberId: images.memberId, bytes: images.bytes }).from(images).where(eq(images.id, id));
  if (!image) return undefined;
  const [shown] = await db()
    .select({ id: images.id })
    .from(images)
    .where(and(eq(images.id, id), shownToReaders(id, image.memberId)));
  if (!shown && member?.id !== image.memberId) return undefined;
  return { id, bytes: image.bytes, file: (method: "GET" | "HEAD") => storage(method, id) };
}
