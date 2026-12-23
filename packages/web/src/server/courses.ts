/**
 * Everything a public page may read. Every function here starts from `isPublished`, so none of them can return a draft
 * or an unpublished course. Pages read courses from this file and nowhere else.
 */
import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { cache } from "react";
import { cleanLine } from "../text";
import { db } from "./db";
import { chapters, courses, lessons, topics } from "./db/schema";

const isPublished = eq(courses.status, "published");
/** Its author has started a lesson and not written anything yet. Readers don't see it. */
const hasWords = eq(lessons.empty, false);

export const coursesPerPage = 12;
/** Longer searches are cut here. The search box then shows what was searched. */
const longestSearch = 100;

const summary = {
  id: courses.id,
  title: courses.title,
  description: courses.description,
  level: courses.level,
  topic: { id: topics.id, name: topics.name },
  cover: courses.cover,
  author: courses.authorName,
};

/** Counted only for the courses on the page. Joining every lesson of every course took 7 times as long. */
const lessonCount = sql<number>`(select count(*)::int from ${chapters} join ${lessons} on ${lessons.chapterId} = ${chapters.id} where ${chapters.courseId} = ${courses.id} and not ${lessons.empty})`;

/** What was asked for, in the form it is searched: no odd spaces, no characters Postgres refuses, no emoji cut in half. */
export const cleanSearch = (words: string) =>
  cleanLine(cleanLine(words).slice(0, longestSearch));

/** Every word has to be somewhere in the title, the description, the level, the author's name or the topic. */
function matches(search: string): SQL | undefined {
  const words = cleanSearch(search).split(" ").filter(Boolean);
  return and(
    ...words.map((word) => {
      const pattern = `%${word.replace(/[\\%_]/g, "\\$&")}%`;
      return or(...[courses.title, courses.description, courses.level, courses.authorName, topics.name].map((column) => ilike(column, pattern)));
    }),
  );
}

/** One page of the catalog, the newest first. A page past the end shows the last one. */
export async function listPublished({ topicId, search = "", page = 1 }: { topicId?: number; search?: string; page?: number } = {}) {
  const where = and(isPublished, topicId === undefined ? undefined : eq(courses.topicId, topicId), matches(search));
  const [found] = await db().select({ total: count() }).from(courses).innerJoin(topics, eq(topics.id, courses.topicId)).where(where);
  const total = found?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / coursesPerPage));
  const shown = Math.min(Math.max(1, Number.isInteger(page) ? page : 1), pageCount);
  const list = await db()
    .select({ ...summary, lessonCount })
    .from(courses)
    .innerJoin(topics, eq(topics.id, courses.topicId))
    .where(where)
    .orderBy(desc(courses.publishedAt), desc(courses.id))
    .limit(coursesPerPage)
    .offset((shown - 1) * coursesPerPage);
  return { courses: list, total, page: shown, pageCount };
}

/** A published course with its chapters and lessons in order, or undefined. Chapters without lessons are left out. */
export const publishedCourse = cache(async (id: number) => {
  const [course] = await db().select(summary).from(courses).innerJoin(topics, eq(topics.id, courses.topicId)).where(and(isPublished, eq(courses.id, id)));
  if (!course) return undefined;
  const rows = await db()
    .select({ chapter: { id: chapters.id, title: chapters.title }, lesson: { id: lessons.id, title: lessons.title } })
    .from(chapters)
    .innerJoin(lessons, eq(lessons.chapterId, chapters.id))
    .where(and(eq(chapters.courseId, course.id), hasWords))
    .orderBy(asc(chapters.position), asc(chapters.id), asc(lessons.position), asc(lessons.id));
  const outline = new Map<number, { id: number; title: string; lessons: { id: number; title: string }[] }>();
  for (const { chapter, lesson } of rows) {
    if (!outline.has(chapter.id)) outline.set(chapter.id, { ...chapter, lessons: [] });
    outline.get(chapter.id)!.lessons.push(lesson);
  }
  return { ...course, chapters: [...outline.values()], lessonCount: rows.length };
});

/** A lesson of a published course, with its place in it, or undefined when the course doesn't have it. */
export const publishedLesson = cache(async (courseId: number, lessonId: number) => {
  const course = await publishedCourse(courseId);
  const all = course?.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({ ...lesson, chapter: chapter.title }))) ?? [];
  const index = all.findIndex((lesson) => lesson.id === lessonId);
  const lesson = all[index];
  if (!course || !lesson) return undefined;
  const [row] = await db().select({ body: lessons.body }).from(lessons).where(eq(lessons.id, lessonId));
  // Deleted between the two questions.
  if (!row) return undefined;
  return { course, lesson: { ...lesson, body: row.body, number: index + 1 }, previous: all[index - 1], next: all[index + 1] };
});

/** What a sitemap lists: a row for each lesson of each published course, and one for a course without any. */
export const publishedAddresses = (most: number) =>
  db()
    .select({ course: { id: courses.id, title: courses.title }, lesson: { id: lessons.id, title: lessons.title } })
    .from(courses)
    .leftJoin(chapters, eq(chapters.courseId, courses.id))
    .leftJoin(lessons, and(eq(lessons.chapterId, chapters.id), hasWords))
    .where(isPublished)
    .orderBy(desc(courses.publishedAt), desc(courses.id), asc(chapters.position), asc(chapters.id), asc(lessons.position), asc(lessons.id))
    .limit(most);
