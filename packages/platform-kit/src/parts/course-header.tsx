import type { ReactNode } from "react";
import { courseByline } from "#lib/course-byline";
import type { CoverKind } from "#lib/covers";
import { Avatar } from "#parts/avatar";
import { Badge } from "#parts/badge";
import { CourseCover } from "#parts/course-cover";

export type { CoverKind };

export type CourseHeaderProps = {
  title: string;
  description?: string;
  topic?: string;
  level?: "Beginner" | "Intermediate" | "Advanced";
  author?: { name: string; image?: string };
  lessonCount?: number;
  cover?: CoverKind;
  /** The page's main button. */
  action?: ReactNode;
};

/** The top of a course page: a CourseCard grown up. It draws the page's h1. */
export function CourseHeader({ title, description, topic, level, author, lessonCount, cover, action }: CourseHeaderProps) {
  const byline = courseByline(author?.name, lessonCount);
  return (
    <div className="@container min-w-0 overflow-hidden rounded-leaf border bg-card text-card-foreground shadow-card">
      <CourseCover kind={cover} />
      <div className="flex min-w-0 flex-col gap-3 p-4 @md:p-6">
        {(topic || level) && (
          <div className="flex flex-wrap items-center gap-2">
            {topic && <Badge tone="primary">{topic}</Badge>}
            {level && <Badge tone="outline">{level}</Badge>}
          </div>
        )}
        <div className="min-w-0 max-w-[62ch]">
          <h1 className="text-[1.75rem] @xl:text-[2.25rem]">{title}</h1>
          {description && <p className="mt-2 text-muted-foreground @xl:text-lg">{description}</p>}
        </div>
        {(byline || action) && (
          <div className="flex min-w-0 flex-col gap-4 @xl:flex-row @xl:flex-wrap @xl:items-center @xl:justify-between">
            {byline && (
              <div className="flex min-w-0 items-center gap-2.5 text-sm text-muted-foreground">
                {author && <Avatar name={author.name} src={author.image} decorative />}
                <span className="min-w-0">{byline}</span>
              </div>
            )}
            {/* A column, so the button is as wide as the box on a phone and beside a list. */}
            {action && <div className="flex min-w-0 flex-col @xl:ml-auto">{action}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
