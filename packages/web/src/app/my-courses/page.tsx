import { Button, ButtonLink } from "@patria/platform-kit/parts/button";
import { MyCourseRows } from "@patria/platform-kit/parts/my-course-rows";
import { CourseSketch } from "@patria/platform-kit/parts/course-sketch";
import type { CourseStateKind } from "@patria/platform-kit/parts/course-state";
import { Invitation } from "@patria/platform-kit/parts/invitation";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { QuickFilter } from "@patria/platform-kit/parts/quick-filter";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { coursePath } from "@/address";
import { ago } from "@/ago";
import { limits } from "@/limits";
import { memberOrSignIn } from "@/server/member";
import { myCourses } from "@/server/writing";
import { coverKind } from "../cover";
import { Said } from "./said";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My courses" };

type Course = Awaited<ReturnType<typeof myCourses>>[number];

const states: Record<CourseStateKind, { filter: string; none: string }> = {
  draft: { filter: "Drafts", none: "You have no drafts." },
  published: { filter: "Published", none: "None of your courses is published." },
  unpublished: { filter: "Unpublished", none: "None of your courses is unpublished." },
  "taken-off": { filter: "Taken off", none: "None of your courses was taken off." },
};
const stateOf = ({ status, takenOff }: Course): CourseStateKind => (takenOff ? "taken-off" : status);

export default async function MyCoursesPage({ searchParams }: { searchParams: Promise<{ show?: string | string[] }> }) {
  const show = [(await searchParams).show].flat()[0];
  if (show !== undefined && !Object.hasOwn(states, show)) notFound();
  const path = (state?: string) => `/my-courses${state ? `?show=${state}` : ""}`;
  const member = await memberOrSignIn(path(show));
  const courses = await myCourses(member);
  const shown = courses.filter((course) => !show || stateOf(course) === show);
  const amount = (state: string) => courses.filter((course) => stateOf(course) === state).length;
  // Only states that a course is in, and the one that was asked for.
  const choices = Object.entries(states)
    .map(([state, { filter }]) => ({ label: filter, href: path(state), count: amount(state), current: state === show }))
    .filter(({ count, current }) => count || current);
  const full = courses.length >= limits.coursesPerMember;
  const now = new Date();
  const write = (
    <ButtonLink variant="primary" icon="plus" href="/my-courses/new">
      Write a course
    </ButtonLink>
  );

  return (
    <Page name="my-courses">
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
      <Said />
      {choices.length > 1 && <QuickFilter label="Show" choices={[{ label: "All", href: path(), count: courses.length, current: !show }, ...choices]} />}
      {shown.length ? (
        <MyCourseRows
          label="My courses"
          items={shown.map((course) => ({
            id: course.id,
            title: course.title,
            href: `/my-courses/${course.id}`,
            state: stateOf(course),
            changed: `Changed ${ago(course.updatedAt, now)}`,
            cover: coverKind(course.cover),
            picture: course.picture ?? undefined,
            moving: `my-${course.id}`,
            see: course.status === "published" && <TextLink alone href={coursePath(course)}>See what readers see</TextLink>,
          }))}
        />
      ) : courses.length ? (
        <StateMessage kind="empty" title={states[show as CourseStateKind].none} action={<ButtonLink href={path()}>{courses.length === 1 ? "Show all courses" : `Show all ${courses.length} courses`}</ButtonLink>} />
      ) : (
        <Invitation
          title="You have not written a course yet"
          description="A course starts with a title. You can publish it as soon as one lesson has text."
          action={write}
          // The card beside the invitation is the one their course will be.
          aside={<CourseSketch title="Your first course" faint author={member.name} />}
        />
      )}
    </Page>
  );
}
