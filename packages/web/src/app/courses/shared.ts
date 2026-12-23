/** What the course page and the lesson page share. */
import { notFound } from "next/navigation";
import { lessonPath } from "@/address";
import type { publishedCourse } from "@/server/courses";

type Course = NonNullable<Awaited<ReturnType<typeof publishedCourse>>>;

/** A missing course or lesson is the site's 404 page. */
export const found = <T>(value: T | undefined): T => value ?? notFound();

/** The course's chapters, as a LessonList takes them. */
export const lessonList = (course: Course, current?: number) =>
  course.chapters.map((chapter) => ({
    id: String(chapter.id),
    title: chapter.title,
    lessons: chapter.lessons.map((lesson) => ({ id: String(lesson.id), title: lesson.title, href: lessonPath(course, lesson), current: lesson.id === current })),
  }));
