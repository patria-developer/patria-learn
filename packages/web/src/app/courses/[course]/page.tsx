import { Breadcrumb } from "@patria/platform-kit/parts/breadcrumb";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { Card } from "@patria/platform-kit/parts/card";
import { CourseHeader } from "@patria/platform-kit/parts/course-header";
import { LessonList } from "@patria/platform-kit/parts/lesson-list";
import { Page } from "@patria/platform-kit/parts/page";
import { Split } from "@patria/platform-kit/parts/split";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { catalogPath, coursePath, idFrom, lessonPath } from "@/address";
import { publishedCourse } from "@/server/courses";
import { pageTags } from "@/server/link-tags";
import { listTopics } from "@/server/topics";
import { siteName } from "@/site";
import { coverKind } from "../../cover";
import { found, lessonList } from "../shared";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ course: string }> };

/** The course at this address. Old or missing words are sent on to the current ones. */
async function courseAt({ params }: Props) {
  const { course: part } = await params;
  const id = idFrom(part);
  const course = found(id === undefined ? undefined : await publishedCourse(id));
  // What address.ts makes has nothing to encode, so the address sent to always matches here.
  if (`/courses/${part}` !== coursePath(course)) redirect(coursePath(course));
  return course;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const course = await courseAt(props);
  const { title, description, author, cover } = course;
  // Apps show the title and the description, so the author is in the description.
  return pageTags({ path: coursePath(course), title, description: `By ${author}. ${description || `A free course on ${siteName}.`}`, cover: coverKind(cover) });
}

export default async function CoursePage(props: Props) {
  const [course, topics] = await Promise.all([courseAt(props), listTopics()]);
  // A hidden topic has no filter to link to.
  const shown = topics.some((topic) => topic.id === course.topic.id);
  const first = course.chapters[0]?.lessons[0];
  return (
    <Page name="course" width="medium">
      <Breadcrumb
        items={[{ label: "Catalog", href: catalogPath() }, { label: course.topic.name, href: shown ? catalogPath({ topic: course.topic.id }) : undefined }, { label: course.title }]}
      />
      <Split
        sideAt="start"
        side={
          <CourseHeader
            title={course.title}
            description={course.description}
            topic={course.topic.name}
            level={course.level}
            author={{ name: course.author }}
            lessonCount={course.lessonCount}
            cover={coverKind(course.cover)}
            action={first && <ButtonLink variant="primary" size="lg" iconEnd="arrow-right" href={lessonPath(course, first)}>Start course</ButtonLink>}
          />
        }
      >
        <Card title="Lessons" level={2}>
          <LessonList chapters={lessonList(course)} />
        </Card>
      </Split>
    </Page>
  );
}
