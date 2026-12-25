import { Page } from "@patria/platform-kit/parts/page";
import type { Metadata } from "next";
import { authorOf } from "../load";
import { CoverForm } from "./cover-form";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ course: string }> };

const at = async ({ params }: Props) => {
  const { course } = await params;
  return authorOf(course, `/my-courses/${encodeURIComponent(course)}/cover`);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { course } = await at(props);
  return { title: `Cover · ${course.details.title}` };
}

export default async function CoverPage(props: Props) {
  const { member, course } = await at(props);
  return (
    <Page name="cover" width="medium">
      <CoverForm key={course.id} course={course} author={member.name} />
    </Page>
  );
}
