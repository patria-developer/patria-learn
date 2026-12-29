/** What a member keeps about their own learning. Everyone reads and changes only their own, and only about published courses. */
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { limits } from "../limits";
import { canBeSeen, clean } from "../text";
import { db } from "./db";
import { chapters, courses, finishedLessons, lessonNotes, lessons, savedCourses } from "./db/schema";
import type { Member } from "./permissions";
import { saving, type Refusal } from "./writing";

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

const mine = (member: Member, courseId: number) => and(eq(savedCourses.memberId, member.id), eq(savedCourses.courseId, courseId));

/** Saves a published course. Again is fine, and keeps the day it was first saved. Any other course is "gone": nobody learns from this that a draft is there. */
export async function saveCourse(member: Member, courseId: number): Promise<{ ok: true } | { ok: false; why: "gone" }> {
  return db().transaction(async (tx) => {
    // Held until the end, so it can't be deleted or unpublished in between.
    const [course] = await tx.select({ id: courses.id }).from(courses).where(and(eq(courses.id, courseId), eq(courses.status, "published"))).for("share");
    if (!course) return { ok: false, why: "gone" };
    await tx.insert(savedCourses).values({ memberId: member.id, courseId }).onConflictDoNothing();
    return { ok: true };
  });
}

/** Forgets that it was saved, also when the course isn't published any more. Fine when it wasn't saved. */
export async function unsaveCourse(member: Member, courseId: number): Promise<{ ok: true }> {
  await db().delete(savedCourses).where(mine(member, courseId));
  return { ok: true };
}

export const isSaved = async (member: Member, courseId: number) => (await db().$count(savedCourses, mine(member, courseId))) > 0;

/** The course of a lesson that readers see. Held until the end of the change, so it can't be deleted or unpublished in between. */
async function readable(tx: Tx, lessonId: number) {
  const [found] = await tx
    .select({ courseId: courses.id })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .innerJoin(courses, eq(courses.id, chapters.courseId))
    .where(and(eq(lessons.id, lessonId), eq(lessons.empty, false), eq(courses.status, "published")))
    .for("share");
  return found?.courseId;
}

/**
 * Marks a lesson that readers see as finished. Its course is saved with it, so My learning has every course someone is in.
 * Again is fine, and keeps the first day. Any other lesson is "gone".
 */
export async function finishLesson(member: Member, lessonId: number): Promise<{ ok: true } | { ok: false; why: "gone" }> {
  return db().transaction(async (tx) => {
    const courseId = await readable(tx, lessonId);
    if (courseId === undefined) return { ok: false, why: "gone" };
    const marked = await tx.insert(finishedLessons).values({ memberId: member.id, lessonId }).onConflictDoNothing().returning({ lessonId: finishedLessons.lessonId });
    // Only the first time: someone who removed the course since doesn't get it back from a second press.
    if (marked.length) await tx.insert(savedCourses).values({ memberId: member.id, courseId }).onConflictDoNothing();
    return { ok: true };
  });
}

/** Takes the mark away. The course stays saved. Fine when it wasn't marked. */
export async function unfinishLesson(member: Member, lessonId: number): Promise<{ ok: true }> {
  await db().delete(finishedLessons).where(and(eq(finishedLessons.memberId, member.id), eq(finishedLessons.lessonId, lessonId)));
  return { ok: true };
}

/** The numbers of the lessons of this course that they finished. */
export async function finishedIn(member: Member, courseId: number) {
  const rows = await db()
    .select({ id: finishedLessons.lessonId })
    .from(finishedLessons)
    .innerJoin(lessons, eq(lessons.id, finishedLessons.lessonId))
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .where(and(eq(finishedLessons.memberId, member.id), eq(chapters.courseId, courseId)));
  return rows.map(({ id }) => id);
}

const myNote = (member: Member, lessonId: number) => and(eq(lessonNotes.memberId, member.id), eq(lessonNotes.lessonId, lessonId));
/** As it was typed, so code keeps its spaces. */
const note = saving.extend({ text: z.string().transform((text) => (canBeSeen(text) ? clean(text).replace(/\r\n?/g, "\n") : "")) });

/** What they wrote under this lesson, the revision a page starts from, and whether they bookmarked it. */
export async function noteOf(member: Member, lessonId: number) {
  const [found] = await db().select({ text: lessonNotes.text, revision: lessonNotes.revision, bookmarked: isNotNull(lessonNotes.bookmarkedAt).mapWith(Boolean) }).from(lessonNotes).where(myNote(member, lessonId));
  return found ?? { text: "", revision: 0, bookmarked: false };
}

/** Bookmarks a lesson that readers see. Again is fine, and keeps the first day. Any other lesson is "gone". */
export async function bookmarkLesson(member: Member, lessonId: number): Promise<{ ok: true } | { ok: false; why: "gone" }> {
  return db().transaction(async (tx) => {
    if ((await readable(tx, lessonId)) === undefined) return { ok: false, why: "gone" };
    await tx
      .insert(lessonNotes)
      .values({ memberId: member.id, lessonId, bookmarkedAt: new Date() })
      .onConflictDoUpdate({ target: [lessonNotes.memberId, lessonNotes.lessonId], set: { bookmarkedAt: sql`coalesce(${lessonNotes.bookmarkedAt}, excluded.bookmarked_at)` } });
    return { ok: true };
  });
}

/** Takes the bookmark away, and leaves the note. Fine when there wasn't one. */
export async function unbookmarkLesson(member: Member, lessonId: number): Promise<{ ok: true }> {
  await db().update(lessonNotes).set({ bookmarkedAt: null }).where(myNote(member, lessonId));
  return { ok: true };
}

/**
 * Saves a note under a lesson that readers see, by the rules of `saving.ts`: "changed" when it was saved from somewhere
 * else since. An emptied note keeps its row, without the words, so another tab still notices.
 */
export async function saveNote(member: Member, lessonId: number, input: unknown): Promise<{ ok: true; revision: number } | { ok: false; why: Refusal }> {
  const { success, data } = note.safeParse(input);
  if (!success) return { ok: false, why: "invalid" };
  const { revision, save, text } = data;
  if (text.length > limits.note) return { ok: false, why: "too-long" };
  return db().transaction(async (tx) => {
    if ((await readable(tx, lessonId)) === undefined) return { ok: false, why: "gone" };
    // First a row, so two first saves at the same moment go one after the other as well.
    await tx.insert(lessonNotes).values({ memberId: member.id, lessonId }).onConflictDoNothing();
    const [now] = await tx.select({ revision: lessonNotes.revision, lastSave: lessonNotes.lastSave }).from(lessonNotes).where(myNote(member, lessonId)).for("update");
    // Saved before, and only the answer got lost.
    if (now!.lastSave === save) return { ok: true, revision: revision + 1 };
    if (now!.revision !== revision) return { ok: false, why: "changed" };
    await tx.update(lessonNotes).set({ text, revision: revision + 1, lastSave: save, updatedAt: new Date() }).where(myNote(member, lessonId));
    return { ok: true, revision: revision + 1 };
  });
}
