import { Page } from "@patria/platform-kit/parts/page";
import type { Metadata } from "next";
import { authorOf } from "./load";
import { CourseForm } from "./course-form";
import { topicOptions } from "./topic-options";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ course: string }> };

const at = async ({ params }: Props) => {
  const { course } = await params;
  return authorOf(course, `/my-courses/${encodeURIComponent(course)}`);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { course } = await at(props);
  return { title: course.details.title };
}

export default async function MyCoursePage(props: Props) {
  const { member, course } = await at(props);
  return (
    <Page name="my-course">
      {/* A new one for another course, so nothing typed for one ends up in another. */}
      <CourseForm key={course.id} memberId={member.id} author={member.name} course={course} topics={await topicOptions(course.details.topicId)} />
    </Page>
  );
}
