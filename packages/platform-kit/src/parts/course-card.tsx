import Link from "#lib/link";
import type { CoverKind } from "#lib/covers";
import { Avatar } from "#parts/avatar";
import { Badge } from "#parts/badge";
import { CourseCover } from "#parts/course-cover";

export type { CoverKind };

export type CourseCardProps = {
  title: string;
  href: string;
  description?: string;
  topic?: string;
  level?: "Beginner" | "Intermediate" | "Advanced";
  /** Shown only for a course that isn't published. */
  status?: "Draft" | "Unpublished";
  author?: { name: string; image?: string };
  lessonCount?: number;
  cover?: CoverKind;
  headingLevel?: 2 | 3;
};

/** The whole card is one link: the title's link stretches over it. */
export function CourseCard({ title, href, description, topic, level, status, author, lessonCount, cover, headingLevel = 2 }: CourseCardProps) {
  const Title = `h${headingLevel}` as const;
  const lessons = lessonCount === undefined ? undefined : lessonCount === 1 ? "1 lesson" : `${lessonCount} lessons`;
  return (
    <article className="relative flex min-w-0 flex-col overflow-hidden rounded-leaf border bg-card text-card-foreground shadow-card transition-transform duration-150 motion-safe:hover:-translate-y-0.5 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring">
      <CourseCover kind={cover} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 px-4 pt-3.5 pb-4">
        {(topic || level || status) && (
          <div className="flex flex-wrap items-center gap-2">
            {topic && <Badge tone="primary">{topic}</Badge>}
            {level && <Badge tone="outline">{level}</Badge>}
            {status && (
              <Badge tone={status === "Draft" ? "muted" : "danger"} dot>
                {status}
              </Badge>
            )}
          </div>
        )}
        <Title className="text-lg leading-tight">
          <Link href={href} className="outline-none after:absolute after:inset-0">
            {title}
          </Link>
        </Title>
        {description && <p className="line-clamp-3 text-sm text-muted-foreground">{description}</p>}
        {(author || lessons) && (
          <div className="mt-auto flex min-w-0 items-center gap-2 pt-1.5 text-[13px] leading-snug text-muted-foreground">
            {author && <Avatar name={author.name} src={author.image} size="sm" decorative />}
            <span className="min-w-0">{[author?.name, lessons].filter(Boolean).join(", ")}</span>
          </div>
        )}
      </div>
    </article>
  );
}
