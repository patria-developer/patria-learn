import { Badge, type BadgeTone } from "@patria/platform-kit/parts/badge";
import { Button, ButtonLink } from "@patria/platform-kit/parts/button";
import { ItemList } from "@patria/platform-kit/parts/item-list";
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

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My courses" };

type Course = Awaited<ReturnType<typeof myCourses>>[number];

type State = "draft" | "published" | "unpublished" | "taken-off";
const states: Record<State, { word: string; tone: BadgeTone; filter: string }> = {
  draft: { word: "Draft", tone: "outline", filter: "Drafts" },
  published: { word: "Published", tone: "primary", filter: "Published" },
  unpublished: { word: "Unpublished", tone: "muted", filter: "Unpublished" },
  "taken-off": { word: "Taken off by an admin", tone: "danger", filter: "Taken off" },
};
const stateOf = ({ status, takenOff }: Course): State => (takenOff ? "taken-off" : status);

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
    <Page name="my-courses" width="medium">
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
      {choices.length > 1 && <QuickFilter label="Show" choices={[{ label: "All", href: path(), count: courses.length, current: !show }, ...choices]} />}
      {shown.length ? (
        <ItemList
          label="My courses"
          headingLevel={2}
          items={shown.map((course) => {
            const { word, tone } = states[stateOf(course)];
            return {
              id: course.id,
              title: course.title,
              href: `/my-courses/${course.id}`,
              badges: <Badge tone={tone}>{word}</Badge>,
              meta: `Changed ${ago(course.updatedAt, now)}`,
              actions: course.status === "published" && <TextLink href={coursePath(course)}>See what readers see</TextLink>,
            };
          })}
        />
      ) : courses.length ? (
        <StateMessage kind="empty" title={`Nothing under “${states[show as State].filter}”`} action={<ButtonLink href={path()}>Show all my courses</ButtonLink>} />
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
