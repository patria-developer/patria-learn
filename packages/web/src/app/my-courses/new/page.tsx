import { Breadcrumb } from "@patria/platform-kit/parts/breadcrumb";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import type { Metadata } from "next";
import { limits } from "@/limits";
import { mentorOrRefused } from "@/server/member";
import { myCourses } from "@/server/writing";
import { tooMany } from "../words";
import { NewCourseForm } from "./new-course-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New course" };

export default async function NewCoursePage() {
  const member = await mentorOrRefused("/my-courses/new");
  const mine = await myCourses(member);
  return (
    <Page name="new-course" width="medium">
      {mine.length >= limits.coursesPerMember ? (
        <>
          <PageHeader above={<Breadcrumb items={[{ label: "My courses", href: "/my-courses" }, { label: "New course" }]} />} title="Write a course" />
          <StateMessage kind="refused" title="You can't make another course yet" description={tooMany} action={<ButtonLink href="/my-courses">Go to my courses</ButtonLink>} />
        </>
      ) : (
        <NewCourseForm memberId={member.id} author={member.name} />
      )}
    </Page>
  );
}
