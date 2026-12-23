import { Breadcrumb } from "@patria/platform-kit/parts/breadcrumb";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import type { Metadata } from "next";
import { limits } from "@/limits";
import { memberOrSignIn } from "@/server/member";
import { listTopics } from "@/server/topics";
import { myCourses } from "@/server/writing";
import { tooMany } from "../words";
import { NewCourseForm } from "./new-course-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New course" };

export default async function NewCoursePage() {
  const member = await memberOrSignIn("/my-courses/new");
  const [topics, mine] = await Promise.all([listTopics(), myCourses(member)]);
  return (
    <Page name="new-course" width="narrow">
      <PageHeader
        above={<Breadcrumb items={[{ label: "My courses", href: "/my-courses" }, { label: "New course" }]} />}
        title="New course"
        description="Start with the basics. Nobody else sees it until you publish, and you can change all of this later."
      />
      {mine.length >= limits.coursesPerMember ? (
        <StateMessage kind="refused" title="You can't make another course yet" description={tooMany} action={<ButtonLink href="/my-courses">Go to my courses</ButtonLink>} />
      ) : !topics.length ? (
        <StateMessage kind="empty" title="No topics to pick yet" description="A course needs a topic, and the list is empty. An admin can add one." />
      ) : (
        <NewCourseForm memberId={member.id} topics={topics} />
      )}
    </Page>
  );
}
