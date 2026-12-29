import { AnswerLine, Answers } from "@patria/platform-kit/parts/answer-line";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { CourseRows } from "@patria/platform-kit/parts/course-rows";
import { CourseSketch } from "@patria/platform-kit/parts/course-sketch";
import { Invitation } from "@patria/platform-kit/parts/invitation";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { Section } from "@patria/platform-kit/parts/section";
import type { Metadata } from "next";
import { catalogPath, coursePath } from "@/address";
import { ago } from "@/ago";
import { savedBy, savedPerStep } from "@/server/courses";
import { memberOrSignIn } from "@/server/member";
import { coverKind } from "../cover";
import { RemoveSaved } from "./remove-saved";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My learning" };

export default async function MyLearningPage({ searchParams }: { searchParams: Promise<{ more?: string | string[] }> }) {
  const member = await memberOrSignIn("/my-learning");
  const { courses, found, steps } = await savedBy(member.id, Number([(await searchParams).more].flat()[0]));
  const now = new Date();
  const left = found - courses.length;
  return (
    <Page name="my-learning">
      <Answers>
        <PageHeader title="My learning" description="The courses you saved, on every device where you sign in. Only you see this page." />
        <AnswerLine />
        {courses.length > 0 ? (
          <Section title="Saved courses">
            <CourseRows
              label="Saved courses"
              rows={courses.map((course) => ({
                id: course.id,
                title: course.title,
                href: coursePath(course),
                author: course.author,
                topic: course.topic.name,
                when: `saved ${ago(course.savedAt, now)}`,
                cover: coverKind(course.cover),
                picture: course.picture ?? undefined,
                actions: <RemoveSaved id={course.id} title={course.title} />,
              }))}
              more={
                found > savedPerStep
                  ? { shown: `Showing ${courses.length} of ${found}`, next: left > 0 ? { href: `/my-learning?more=${steps + 1}`, label: `Show ${Math.min(savedPerStep, left)} more` } : undefined }
                  : undefined
              }
            />
          </Section>
        ) : (
          <Invitation
            title="You have not saved a course yet"
            description="Open a course and press “Save course”. Then you find it here, also on your other devices."
            action={
              <ButtonLink variant="primary" href={catalogPath()}>
                Browse the catalog
              </ButtonLink>
            }
            aside={<CourseSketch title="A course you like" faint author="Its author" />}
          />
        )}
      </Answers>
    </Page>
  );
}
