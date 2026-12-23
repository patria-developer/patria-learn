import { CourseGrid, Page, Skeleton } from "@patria/platform-kit";

export default function Loading() {
  return (
    <Page>
      <Skeleton shape="title" />
      <CourseGrid>
        <Skeleton shape="course-card" />
        <Skeleton shape="course-card" />
        <Skeleton shape="course-card" />
      </CourseGrid>
    </Page>
  );
}
