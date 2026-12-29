import { Breadcrumb } from "@patria/platform-kit/parts/breadcrumb";
import { LessonAside } from "@patria/platform-kit/parts/lesson-aside";
import { LessonHeader } from "@patria/platform-kit/parts/lesson-header";
import { LessonList } from "@patria/platform-kit/parts/lesson-list";
import { CourseEnd, LessonNav } from "@patria/platform-kit/parts/lesson-nav";
import { Page } from "@patria/platform-kit/parts/page";
import { SidebarLayout } from "@patria/platform-kit/parts/sidebar-layout";
import { Stack } from "@patria/platform-kit/parts/stack";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { catalogPath, coursePath, idFrom, lessonPath } from "@/address";
import { LessonBlocks, lessonParts } from "@/lesson-blocks";
import { moreCourses, publishedLesson } from "@/server/courses";
import { pageTags } from "@/server/link-tags";
import { siteName } from "@/site";
import { coverKind } from "../../../cover";
import { More } from "../../more";
import { MemberTools } from "../../member-tools";
import { found, lessonList, readerOf } from "../../shared";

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

/** Where the list on a phone is, for the button that opens it. */
const outline = "lesson-outline";

export default async function LessonPage(props: Props) {
  const { course, lesson, previous, next } = await lessonAt(props);
  const [further, reader] = await Promise.all([next ? undefined : moreCourses(course.id), readerOf(course.id, lesson.id)]);
  const link = (to: typeof previous) => to && { title: to.title, href: lessonPath(course, to) };
  return (
    <SidebarLayout
      sheetId={outline}
      sidebar={<LessonList courseTitle={course.title} courseHref={coursePath(course)} chapters={lessonList(course, lesson.id, reader?.finished)} />}
      beside={<LessonAside parts={lessonParts(lesson.body)} next={link(next)} />}
    >
      <Page name="lesson" width="column">
        <LessonHeader
          above={<Breadcrumb parents oneLine items={[{ label: "Catalog", href: catalogPath() }, { label: course.title, href: coursePath(course) }]} />}
          title={lesson.title}
          number={lesson.number}
          of={course.lessonCount}
          chapter={lesson.chapter}
          outlineId={outline}
          remember={{
            course: course.id,
            lesson: lesson.id,
            at: lesson.number - 1,
            of: course.lessonCount,
            title: lesson.title,
            courseTitle: course.title,
            href: lessonPath(course, lesson),
          }}
        />
        <LessonBlocks body={lesson.body} />
        {/* A new one for each lesson: it keeps what was pressed and typed. */}
        {reader?.note && <MemberTools key={lesson.id} memberId={reader.id} lesson={lesson.id} note={reader.note} finished={reader.finished.includes(lesson.id)} />}
        {next ? (
          <LessonNav previous={link(previous)} next={link(next)} />
        ) : (
          <Stack gap="sm">
            <CourseEnd courseTitle={course.title} courseHref={coursePath(course)} catalogHref={catalogPath()} previous={link(previous)} />
            <More found={further} narrow />
          </Stack>
        )}
      </Page>
    </SidebarLayout>
  );
}
