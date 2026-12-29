/** What a member keeps about their own learning. Everyone reads and changes only their own, and only about published courses. */
import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { courses, savedCourses } from "./db/schema";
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
