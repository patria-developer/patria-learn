import { Badge, type BadgeTone } from "@patria/platform-kit/parts/badge";
import { Button, ButtonLink } from "@patria/platform-kit/parts/button";
import { ItemList } from "@patria/platform-kit/parts/item-list";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import type { Metadata } from "next";
import { coursePath } from "@/address";
import { ago } from "@/ago";
import { limits } from "@/limits";
import { memberOrSignIn } from "@/server/member";
import { myCourses } from "@/server/writing";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My courses" };

type Course = Awaited<ReturnType<typeof myCourses>>[number];

function state({ status, takenOff }: Course): { word: string; tone: BadgeTone } {
  if (takenOff) return { word: "Taken off by an admin", tone: "danger" };
  if (status === "published") return { word: "Published", tone: "primary" };
  if (status === "unpublished") return { word: "Unpublished", tone: "muted" };
  return { word: "Draft", tone: "outline" };
}

export default async function MyCoursesPage() {
  const member = await memberOrSignIn("/my-courses");
  const courses = await myCourses(member);
  const full = courses.length >= limits.coursesPerMember;
  const now = new Date();
  const write = (
    <ButtonLink variant="primary" icon="plus" href="/my-courses/new">
      Write a course
    </ButtonLink>
  );

  return (
    <Page name="my-courses" width="narrow">
      <PageHeader
        title="My courses"
        description={full ? `You have ${limits.coursesPerMember} courses, the most one member can have. Delete one to write another.` : undefined}
        action={
          courses.length > 0 &&
          (full ? (
            <Button variant="primary" icon="plus" disabled>
              Write a course
            </Button>
          ) : (
            write
          ))
        }
      />
      {courses.length ? (
        <ItemList
          label="My courses"
          headingLevel={2}
          items={courses.map((course) => {
            const { word, tone } = state(course);
            return {
              id: course.id,
              title: course.title,
              href: `/my-courses/${course.id}`,
              badges: <Badge tone={tone}>{word}</Badge>,
              meta: `Changed ${ago(course.updatedAt, now)}`,
              links: course.status === "published" && <TextLink href={coursePath(course)}>See what readers see</TextLink>,
            };
          })}
        />
      ) : (
        <StateMessage
          kind="empty"
          title="No courses yet"
          description="The courses you write show up here: your drafts and the published ones. A draft is seen only by you."
          action={write}
        />
      )}
    </Page>
  );
}
