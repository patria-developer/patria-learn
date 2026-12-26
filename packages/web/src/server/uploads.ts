/**
 * What members upload: pictures and files. Both have a row in `images` and their bytes in the image storage, and both
 * take from the one room a member has. Kept apart from `images.ts`, so a file never needs sharp.
 */
import { randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { FileKind } from "../file-kinds";
import { isImageId } from "../lesson-json";
import { limits } from "../limits";
import { db } from "./db";
import { images, members } from "./db/schema";
import { deleteFiles, removeUnused, shownToReaders } from "./image-cleanup";
import type { Member } from "./permissions";
import { storage } from "./storage";

/** An upload this recent may be in a text that isn't saved yet, so running out of room doesn't remove it. */
const keptWhenFull = 24 * 60 * 60 * 1000;

/**
 * Stores what a member uploaded, as the server made or checked it. A picture comes with its size, a file with its kind.
 * When the member's room is full, their unused uploads go first, and it is refused when it still doesn't fit.
 */
export async function keepUpload(member: Member, data: Uint8Array<ArrayBuffer>, about: { width: number; height: number } | { kind: FileKind }): Promise<{ id: string } | { problem: "no-space" }> {
  const id = randomBytes(16).toString("hex");
  // The file first and the row second, so a row never points at nothing.
  let saved = false;
  try {
    const { ok, status } = await storage("PUT", id, data);
    if (!ok) throw new Error(`the image storage answered ${status}`);
    const { full, removed } = await db().transaction(async (tx) => {
      // One upload of a member at a time gets past here, so two can't both take the last free room.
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
      await tx.insert(images).values({ width: 0, height: 0, ...about, id, memberId: member.id, bytes: data.byteLength });
      return { full: false, removed };
    });
    saved = !full;
    await deleteFiles(removed);
    return full ? { problem: "no-space" } : { id };
  } finally {
    if (!saved) await deleteFiles([id]);
  }
}

/**
 * A picture or a file this person may get, or undefined. Everyone may get it when a published course of the member who
 * uploaded it shows it. Otherwise only that member may. A picture is never given as a file, nor a file as a picture.
 */
export async function readUpload(id: string, member: Member | undefined, what: "picture" | "file") {
  if (!isImageId(id)) return undefined;
  const [upload] = await db().select({ memberId: images.memberId, bytes: images.bytes, kind: images.kind }).from(images).where(eq(images.id, id));
  if (!upload || (upload.kind === null) !== (what === "picture")) return undefined;
  const [shown] = await db()
    .select({ id: images.id })
    .from(images)
    .where(and(eq(images.id, id), shownToReaders(id, upload.memberId)));
  if (!shown && member?.id !== upload.memberId) return undefined;
  return { id, bytes: upload.bytes, kind: upload.kind, file: (method: "GET" | "HEAD", how?: { passedOn: boolean }) => storage(method, id, undefined, how) };
}
