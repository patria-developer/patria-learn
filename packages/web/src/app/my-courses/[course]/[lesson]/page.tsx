import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { mentorOrRefused } from "@/server/member";
import { myCourse, myLesson } from "@/server/writing";
import { numberFrom } from "../load";
import { LessonForm } from "./lesson-form";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ course: string; lesson: string }> };

const load = cache(async (coursePart: string, lessonPart: string) => {
  const member = await mentorOrRefused(`/my-courses/${encodeURIComponent(coursePart)}/${encodeURIComponent(lessonPart)}`);
  const courseId = numberFrom(coursePart);
  const lessonId = numberFrom(lessonPart);
  if (courseId === undefined || lessonId === undefined) notFound();
  const [found, course] = await Promise.all([myLesson(member, courseId, lessonId), myCourse(member, courseId)]);
  if (!found || !course) notFound();
  const { id, status, takenOff } = course;
  return { member, lesson: found.lesson, course: { id, title: found.course.title, status, takenOff, details: course.details, revision: course.revision, outline: course.outline } };
});
const at = async ({ params }: Props) => {
  const part = await params;
  return load(part.course, part.lesson);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { course, lesson } = await at(props);
  return { title: `${lesson.title} · ${course.title}` };
}

export default async function MyLessonPage(props: Props) {
  const { member, course, lesson } = await at(props);
  // Another lesson gets an editor of its own.
  return <LessonForm key={lesson.id} memberId={member.id} course={course} lesson={lesson} />;
}
