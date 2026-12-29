/** What the course page and the lesson page share. */
import { notFound, unstable_rethrow } from "next/navigation";
import { lessonPath } from "@/address";
import type { publishedCourse } from "@/server/courses";
import { finishedIn, isSaved, noteOf } from "@/server/learning";
import { currentMember } from "@/server/member";
import { whatWentWrong } from "@/server/what-went-wrong";

type Course = NonNullable<Awaited<ReturnType<typeof publishedCourse>>>;

/** A missing course or lesson is the site's 404 page. */
export const found = <T>(value: T | undefined): T => value ?? notFound();

/**
 * Whether the reader saved this course, the lessons of it that they finished, and what they wrote under this one.
 * Undefined for a visitor, and when it can't be told: reading goes on without it.
 */
export async function readerOf(courseId: number, lessonId?: number) {
  try {
    const member = await currentMember();
    if (!member) return undefined;
    const [saved, finished, note] = await Promise.all([isSaved(member, courseId), finishedIn(member, courseId), lessonId === undefined ? undefined : noteOf(member, lessonId)]);
    return { id: member.id, saved, finished, note };
  } catch (error) {
    unstable_rethrow(error);
    console.error("A course page couldn't tell how far its reader is:", whatWentWrong(error));
    return undefined;
  }
}

/** The course's chapters, as a LessonList takes them. */
export const lessonList = (course: Course, current?: number, finished: number[] = []) =>
  course.chapters.map((chapter) => ({
    id: String(chapter.id),
    title: chapter.title,
    lessons: chapter.lessons.map((lesson) => ({ id: String(lesson.id), title: lesson.title, href: lessonPath(course, lesson), current: lesson.id === current, finished: finished.includes(lesson.id) })),
  }));
