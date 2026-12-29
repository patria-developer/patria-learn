/** What a member keeps about their own learning. Everyone reads and changes only their own, and only about published courses. */
import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { chapters, courses, finishedLessons, lessons, savedCourses } from "./db/schema";
import type { Member } from "./permissions";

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

/**
 * Marks a lesson that readers see as finished. Its course is saved with it, so My learning has every course someone is in.
 * Again is fine, and keeps the first day. Any other lesson is "gone".
 */
export async function finishLesson(member: Member, lessonId: number): Promise<{ ok: true } | { ok: false; why: "gone" }> {
  return db().transaction(async (tx) => {
    const [found] = await tx
      .select({ courseId: courses.id })
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .innerJoin(courses, eq(courses.id, chapters.courseId))
      .where(and(eq(lessons.id, lessonId), eq(lessons.empty, false), eq(courses.status, "published")))
      .for("share");
    if (!found) return { ok: false, why: "gone" };
    const marked = await tx.insert(finishedLessons).values({ memberId: member.id, lessonId }).onConflictDoNothing().returning({ lessonId: finishedLessons.lessonId });
    // Only the first time: someone who removed the course since doesn't get it back from a second press.
    if (marked.length) await tx.insert(savedCourses).values({ memberId: member.id, courseId: found.courseId }).onConflictDoNothing();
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
