/** What the course page and the lesson page share. */
import { notFound, unstable_rethrow } from "next/navigation";
import { lessonPath } from "@/address";
import type { publishedCourse } from "@/server/courses";
import { isSaved } from "@/server/learning";
import { currentMember } from "@/server/member";
import { whatWentWrong } from "@/server/what-went-wrong";

type Course = NonNullable<Awaited<ReturnType<typeof publishedCourse>>>;

/** A missing course or lesson is the site's 404 page. */
export const found = <T>(value: T | undefined): T => value ?? notFound();

/** Whether the reader saved this course. Undefined for a visitor, and when it can't be told: reading goes on without it. */
export async function savedByReader(courseId: number) {
  try {
    const member = await currentMember();
    return member && (await isSaved(member, courseId));
  } catch (error) {
    unstable_rethrow(error);
    console.error("A course page couldn't tell whether its reader saved it:", whatWentWrong(error));
    return undefined;
  }
}

/** The course's chapters, as a LessonList takes them. */
export const lessonList = (course: Course, current?: number) =>
  course.chapters.map((chapter) => ({
    id: String(chapter.id),
    title: chapter.title,
    lessons: chapter.lessons.map((lesson) => ({ id: String(lesson.id), title: lesson.title, href: lessonPath(course, lesson), current: lesson.id === current })),
  }));
