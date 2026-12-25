/** "More courses", under a course and after its last lesson. */
import { CourseCard } from "@patria/platform-kit/parts/course-card";
import { MoreCourses } from "@patria/platform-kit/parts/more-courses";
import { catalogPath, coursePath } from "@/address";
import type { moreCourses } from "@/server/courses";
import { coverKind } from "../cover";

type Found = NonNullable<Awaited<ReturnType<typeof moreCourses>>>;

/**
 * The list is named after the topic only when its cards are from that topic. Without any such course it shows the
 * newest of the others, and says so.
 */
export function More({ found, narrow }: { found: Found | undefined; narrow?: boolean }) {
  if (!found?.courses.length) return null;
  const { topic, inTopic } = found;
  const same = found.courses.filter((course) => course.topic.id === topic.id);
  const named = same.length > 0 && !topic.hidden;
  return (
    <MoreCourses
      narrow={narrow}
      title={!same.length ? "Newest courses" : named && topic.name !== "Other" ? `More ${topic.name} courses` : "More courses"}
      all={named ? { label: `All ${inTopic} in ${topic.name}`, href: catalogPath({ topic: topic.id }) } : undefined}
    >
      {(same.length ? same : found.courses).map((course) => {
        // A CourseCard is given more than it takes today, so it can show the picture once it knows how.
        const card = {
          title: course.title,
          href: coursePath(course),
          description: narrow ? undefined : course.description,
          level: course.level,
          author: { name: course.author },
          lessonCount: course.lessonCount,
          cover: coverKind(course.cover),
          picture: course.picture,
          headingLevel: 3 as const,
        };
        return <CourseCard key={course.id} {...card} />;
      })}
    </MoreCourses>
  );
}
