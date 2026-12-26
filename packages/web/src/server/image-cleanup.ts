/**
 * Which pictures and files a lesson or a course's cover shows, and removing the ones nobody uses. A file readers
 * download is a row of `images` like a picture, so where this says "picture" it holds for both. Kept apart from
 * `images.ts`, because `ops.mjs` has this and must not have sharp.
 *
 * A lesson only counts when it is in a course of the member who uploaded the picture. Pasting another member's picture
 * doesn't publish it, and doesn't keep it.
 *
 * A course's cover picture is always its author's own. What keeps it from being removed is a trigger in the database
 * (migration 0004), so nothing here has to.
 */
import { and, eq, lt, notExists, sql } from "drizzle-orm";
import { db } from "./db";
import { chapters, courses, images, lessons } from "./db/schema";
import { storage } from "./storage";

/**
 * True when a published course of this member shows the picture, in a lesson or as its cover.
 *
 * `@>` is what the GIN index on `lessons.images` answers. `offset 0` makes Postgres find those lessons first: without
 * it, it starts from the member's courses and reads every lesson they have, and never uses the index.
 */
export function shownToReaders(id: string, memberId: string) {
  return sql`(exists (
    select 1 from (select ${lessons.chapterId} from ${lessons} where ${lessons.images} @> array[${id}]::text[] offset 0) as showing
    join ${chapters} on ${chapters.id} = showing.chapter_id
    join ${courses} on ${courses.id} = ${chapters.courseId}
    where ${courses.authorId} = ${memberId} and ${courses.status} = 'published'
  ) or exists (
    select 1 from ${courses} where ${courses.coverImage} = ${id} and ${courses.authorId} = ${memberId} and ${courses.status} = 'published'
  ))`;
}

/**
 * Removes the rows of pictures no lesson of their member uses. For the nightly cleanup, `unusedSince` also counts when one
 * was taken out of a lesson: it may be pasted into another tomorrow. A member who runs out of space takes pictures out to
 * make room at once, so then only the upload counts, `uploadedBefore`. The files are still there:
 * the caller deletes them after the rows are gone for good, so there is never a row without its file.
 */
export function removeUnused(from: Pick<ReturnType<typeof db>, "select" | "delete">, { memberId, ...before }: { memberId?: string } & ({ unusedSince: Date } | { uploadedBefore: Date })) {
  // Every picture in use, read once. Asking lesson by lesson for each picture took minutes on a full database.
  const used = from
    .select({ image: sql<string>`unnest(${lessons.images})`.as("image"), by: courses.authorId })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .innerJoin(courses, eq(courses.id, chapters.courseId))
    .where(memberId === undefined ? undefined : eq(courses.authorId, memberId))
    .as("used");
  return from
    .delete(images)
    .where(
      and(
        memberId === undefined ? undefined : eq(images.memberId, memberId),
        "unusedSince" in before ? lt(images.lastUsedAt, before.unusedSince) : lt(images.createdAt, before.uploadedBefore),
        notExists(from.select({ one: sql`1` }).from(used).where(and(eq(used.image, images.id), eq(used.by, images.memberId)))),
      ),
    )
    .returning({ id: images.id, bytes: images.bytes });
}

/** Deletes files whose rows are gone. One that stays behind is only wasted space, so it is logged and not thrown. */
export async function deleteFiles(ids: string[]) {
  let left = 0;
  for (const id of ids) {
    try {
      const { ok, status } = await storage("DELETE", id);
      if (!ok && status !== 404) throw new Error(`the image storage answered ${status}`);
    } catch (error) {
      left++;
      console.error(`Images: the file ${id} is still in the image storage:`, error instanceof Error ? error.message : error);
    }
  }
  return left;
}

/** Removes every picture that no lesson has used since then. `bytes` is what their files took. */
export async function cleanImages({ unusedSince }: { unusedSince: Date }) {
  const gone = await removeUnused(db(), { unusedSince });
  const filesLeft = await deleteFiles(gone.map((image) => image.id));
  return { removed: gone.length, bytes: gone.reduce((sum, image) => sum + image.bytes, 0), filesLeft };
}
