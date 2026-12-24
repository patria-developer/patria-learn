import Link from "#lib/link";
import { courseByline } from "#lib/course-byline";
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

/** The whole card is one link: the title's link stretches over it. Long texts are cut off here. The course's page has room for them. */
export function CourseCard({ title, href, description, topic, level, status, author, lessonCount, cover, headingLevel = 2 }: CourseCardProps) {
  const Title = `h${headingLevel}` as const;
  const byline = courseByline(author?.name, lessonCount);
  return (
    <article className="relative flex min-w-0 flex-col overflow-hidden rounded-leaf border bg-card text-card-foreground shadow-card transition-transform duration-150 motion-safe:hover:-translate-y-0.5 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring">
      <CourseCover kind={cover} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 px-4 pt-3.5 pb-4">
        {(topic || level || status) && (
          <div className="flex flex-wrap items-center gap-2">
            {(topic || level) && (
              <div className="flex max-w-full gap-2 max-[20rem]:flex-wrap">
                {topic && (
                  <div className="flex min-w-0">
                    <Badge tone="primary">{topic}</Badge>
                  </div>
                )}
                {level && (
                  <div className="flex shrink-0">
                    <Badge tone="outline">{level}</Badge>
                  </div>
                )}
              </div>
            )}
            {status && (
              <Badge tone={status === "Draft" ? "muted" : "danger"} dot>
                {status}
              </Badge>
            )}
          </div>
        )}
        {/* The box that cuts off a long text is a little higher than its lines, or it also cuts the accent of an "É". */}
        <Title className="-mt-[0.1em] line-clamp-2 pt-[0.1em] text-lg leading-tight">
          <Link href={href} className="outline-none after:absolute after:inset-0">
            {title}
          </Link>
        </Title>
        {description && <p className="line-clamp-3 text-sm text-muted-foreground">{description}</p>}
        {byline && (
          <div className="mt-auto flex min-w-0 items-center gap-2 pt-1.5 text-[0.8125rem] leading-snug text-muted-foreground">
            {author && <Avatar name={author.name} src={author.image} size="sm" decorative />}
            {/* Only the name gives way, so the number of lessons is always there. */}
            <span className="flex min-w-0 whitespace-pre [&>bdi]:-my-[0.1em] [&>bdi]:truncate [&>bdi]:py-[0.1em]">{byline}</span>
          </div>
        )}
      </div>
    </article>
  );
}
