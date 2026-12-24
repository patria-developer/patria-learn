import { Breadcrumb } from "@patria/platform-kit/parts/breadcrumb";
import { LessonList } from "@patria/platform-kit/parts/lesson-list";
import { LessonNav } from "@patria/platform-kit/parts/lesson-nav";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { SidebarLayout } from "@patria/platform-kit/parts/sidebar-layout";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { catalogPath, coursePath, idFrom, lessonPath } from "@/address";
import { LessonBlocks } from "@/lesson-blocks";
import { publishedLesson } from "@/server/courses";
import { pageTags } from "@/server/link-tags";
import { siteName } from "@/site";
import { coverKind } from "../../../cover";
import { found, lessonList } from "../../shared";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ course: string; lesson: string }> };

/** The lesson at this address. Old or missing words are sent on to the current ones. */
async function lessonAt({ params }: Props) {
  const part = await params;
  const courseId = idFrom(part.course);
  const lessonId = idFrom(part.lesson);
  const at = found(courseId === undefined || lessonId === undefined ? undefined : await publishedLesson(courseId, lessonId));
  const path = lessonPath(at.course, at.lesson);
  if (`/courses/${part.course}/${part.lesson}` !== path) redirect(path);
  return at;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { course, lesson } = await lessonAt(props);
  return pageTags({
    path: lessonPath(course, lesson),
    title: `${lesson.title} · ${course.title}`,
    description: `By ${course.author}. Lesson ${lesson.number} of ${course.lessonCount} in “${course.title}”, a free course on ${siteName}.`,
    cover: coverKind(course.cover),
  });
}

export default async function LessonPage(props: Props) {
  const { course, lesson, previous, next } = await lessonAt(props);
  const link = (to: typeof previous) => to && { title: to.title, href: lessonPath(course, to) };
  return (
    <SidebarLayout sidebar={<LessonList courseTitle={course.title} courseHref={coursePath(course)} chapters={lessonList(course, lesson.id)} />}>
      <Page name="lesson" width="narrow">
        <PageHeader
          above={<Breadcrumb items={[{ label: "Catalog", href: catalogPath() }, { label: course.title, href: coursePath(course) }, { label: lesson.title }]} />}
          eyebrow={`Lesson ${lesson.number} of ${course.lessonCount}`}
          within={lesson.chapter}
          title={lesson.title}
        />
        <LessonBlocks body={lesson.body} />
        <LessonNav previous={link(previous)} next={link(next)} finishHref={catalogPath()} />
      </Page>
    </SidebarLayout>
  );
}
