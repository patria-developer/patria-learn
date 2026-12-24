import { Page } from "@patria/platform-kit/parts/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { memberOrSignIn } from "@/server/member";
import { myCourse, myLesson } from "@/server/writing";
import { numberFrom } from "../load";
import { LessonForm } from "./lesson-form";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ course: string; lesson: string }> };

const load = cache(async (coursePart: string, lessonPart: string) => {
  const member = await memberOrSignIn(`/my-courses/${encodeURIComponent(coursePart)}/${encodeURIComponent(lessonPart)}`);
  const courseId = numberFrom(coursePart);
  const lessonId = numberFrom(lessonPart);
  if (courseId === undefined || lessonId === undefined) notFound();
  const [found, course] = await Promise.all([myLesson(member, courseId, lessonId), myCourse(member, courseId)]);
  if (!found || !course) notFound();
  return { member, ...found, outline: course.outline };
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
  const { member, course, lesson, outline } = await at(props);
  const all = outline.flatMap((chapter) => chapter.lessons.map((each) => ({ ...each, chapter: chapter.title })));
  const index = all.findIndex((each) => each.id === lesson.id);
  const link = (to: (typeof all)[number] | undefined) => to && { title: to.title, href: `/my-courses/${course.id}/${to.id}` };
  return (
    <Page name="my-lesson" width="narrow">
      <LessonForm
        // Another lesson gets an editor of its own.
        key={lesson.id}
        memberId={member.id}
        course={course}
        lesson={lesson}
        eyebrow={all[index] && `Lesson ${index + 1} of ${all.length}`}
        chapter={all[index]?.chapter}
        previous={link(all[index - 1])}
        next={link(all[index + 1])}
      />
    </Page>
  );
}
