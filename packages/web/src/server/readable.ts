import { and, eq } from "drizzle-orm";
import type { db } from "./db";
import { chapters, lessons } from "./db/schema";

/** What readers still need before a course can be in the catalog: a description, and one lesson with something in it. */
export async function missing(from: Pick<ReturnType<typeof db>, "select">, course: { id: number; description: string }) {
  const [written] = await from
    .select({ id: lessons.id })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .where(and(eq(chapters.courseId, course.id), eq(lessons.empty, false)))
    .limit(1);
  return { description: !course.description, lesson: !written };
}
