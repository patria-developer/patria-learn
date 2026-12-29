import { Breadcrumb } from "@patria/platform-kit/parts/breadcrumb";
import { CourseCard } from "@patria/platform-kit/parts/course-card";
import { CourseGrid } from "@patria/platform-kit/parts/course-grid";
import { CourseLayout } from "@patria/platform-kit/parts/course-layout";
import { MentorHeader } from "@patria/platform-kit/parts/mentor-header";
import { Page } from "@patria/platform-kit/parts/page";
import { Section } from "@patria/platform-kit/parts/section";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import type { Metadata } from "next";
import { catalogPath, coursePath, mentorPath } from "@/address";
import { listPublished } from "@/server/courses";
import { pageTags } from "@/server/link-tags";
import { publicMentor } from "@/server/mentors";
import { siteName } from "@/site";
import { zoneName } from "@/time-zone";
import { found } from "../../courses/shared";
import { coverKind } from "../../cover";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ mentor: string }> };

/** The mentor at this address. Suspended, without the role, without a page or nobody at all: each is the same 404. */
const mentorAt = async ({ params }: Props) => found(await publicMentor((await params).mentor));

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { id, name, headline } = await mentorAt(props);
  return pageTags({ path: mentorPath(id), title: name, description: `A mentor on ${siteName}. ${headline}` });
}

export default async function MentorPage(props: Props) {
  const mentor = await mentorAt(props);
  const { courses, total } = await listPublished({ author: mentor.id });
  return (
    <Page name="mentor" width="full" gap="sm">
      <Breadcrumb parents items={[{ label: "Catalog", href: catalogPath() }]} />
      <CourseLayout
        header={
          <MentorHeader
            name={mentor.name}
            headline={mentor.headline}
            about={mentor.bio}
            topics={mentor.topics.map(({ name }) => ({ name }))}
            languages={mentor.languages}
            timeZone={zoneName(mentor.timeZone)}
            open={mentor.open}
          />
        }
      >
        <Section title="Courses" action={total > courses.length && <TextLink alone href={catalogPath({ author: mentor.id })}>{`All ${total} courses`}</TextLink>}>
          {courses.length > 0 ? (
            <CourseGrid fill rows={courses.length <= 3}>
              {courses.map((course) => (
                <CourseCard
                  key={course.id}
                  title={course.title}
                  href={coursePath(course)}
                  description={course.description}
                  topic={course.topic.name}
                  level={course.level}
                  author={{ name: course.author }}
                  lessonCount={course.lessonCount}
                  cover={coverKind(course.cover)}
                  picture={course.picture}
                  seed={course.id}
                  transitionName={`course-${course.id}`}
                  headingLevel={3}
                />
              ))}
            </CourseGrid>
          ) : (
            <StateMessage kind="empty" headingLevel={3} title="No courses yet" description={`When ${mentor.name} publishes one, it shows here.`} />
          )}
        </Section>
      </CourseLayout>
    </Page>
  );
}
